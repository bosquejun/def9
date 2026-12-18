import type { AuthProvider } from "../app/auth.ts"
import { undeclaredEnv } from "../app/env.ts"
import { createLogger } from "../app/logger.ts"
import { createDatabases } from "../app/databases.ts"
import { findDrift } from "../app/drift.ts"
import { createHealthCheck } from "../app/health.ts"
import {
  findMigrations,
  migrateAtStartup,
  type MigrationSet,
} from "../app/migrations.ts"
import {
  frameworkRuntimeSchema,
  type AppSetup,
  type DatabaseProvider,
  type FrameworkRuntime,
  type HandlerRegistration,
} from "../app/providers.ts"
import {
  appConfigSchema,
  configEnvDeclarations,
  findAuthSource,
  installedModule,
  unwrapModule,
  type AppConfig,
  type ServerModule,
} from "../app/config.ts"
import type { Module } from "../contract/module.ts"
import { installedPermissions } from "../contract/permissions.ts"
import { createRateLimiter } from "../rate-limit/limiter.ts"
import { memoryRateLimit } from "../rate-limit/store.ts"
import { deferredAuthProvider, loadAuthProvider } from "./auth-provider.ts"
import { announceAdmin, mountAdmin } from "./admin/index.ts"
import { findHandlerSources, loadModuleHandlers } from "./discovery.ts"
import { createActorApi } from "./api.ts"
import type { HandlerGroup } from "./handlers.ts"
import {
  assembleModules,
  moduleServices,
  type ModuleRunner,
  type ModuleSetup,
} from "./runner.ts"

type ConfiguredHandlerGroup<Entry> = Entry extends {
  module: infer Definition extends Module
}
  ? HandlerGroup<Definition>
  : Entry extends Module
    ? HandlerGroup<Entry>
    : never

type InstalledIn<Config extends AppConfig> =
  Config["modules"][number] extends infer Entry
    ? Entry extends { module: infer Definition extends Module }
      ? Definition
      : Extract<Entry, Module>
    : never

type AppHandlerGroup<Config extends AppConfig> = ConfiguredHandlerGroup<
  Config["modules"][number]
>

/** Creates an app whose startup applies or checks migrations, loads module handlers, and starts the configured host. */
export function createApp<const Config extends AppConfig>(
  config: Config,
  ...groups: AppHandlerGroup<NoInfer<Config>>[]
) {
  appConfigSchema.parse(config)
  const logger = createLogger(config.logger)
  const undeclared = undeclaredEnv(configEnvDeclarations(config))
  if (undeclared.length) {
    logger.warn(
      `Def9: ${undeclared.join(", ")} ${undeclared.length === 1 ? "is" : "are"} set but not declared by the app or any installed module, so Def9 ignores ${undeclared.length === 1 ? "it" : "them"}. Check the spelling, or declare ${undeclared.length === 1 ? "it" : "them"} with defineEnv().`
    )
  }
  const appRoot = process.cwd()
  const { framework: frameworkProvider } = config
  const authSource = findAuthSource(config.modules)
  // A module's authProvider loader runs at startup, once its services exist.
  let loadedAuth: AuthProvider | undefined
  const auth =
    authSource && (authSource.auth ?? deferredAuthProvider(() => loadedAuth))
  const moduleOptions = new Map(
    config.modules.map((entry) => {
      const { module, options } = installedModule(entry)
      return [module, options] as const
    })
  )
  const getOptions = (module: Module) => moduleOptions.get(module)
  const configuredModules = config.modules.map(unwrapModule)
  const serverModules = config.modules.filter(
    (entry): entry is ServerModule => "module" in entry
  )
  const setupModules = serverModules.filter(({ setup }) => setup)
  const explicit = new Set(
    [...groups, ...setupModules].map(({ module }) => module)
  )
  const handlerSources = findHandlerSources(
    appRoot,
    configuredModules.filter((module) => !explicit.has(module))
  )
  // The config builder types setup from this database provider's open result.
  const setup = config.setup as
    AppSetup<DatabaseProvider | undefined> | undefined
  const databases = createDatabases(config)
  const getDatabase = databases.forModule
  const rateLimit = config.security?.rateLimit
  const rateLimiter = createRateLimiter({
    logger,
    enabled: rateLimit !== false,
    default: rateLimit ? rateLimit.default : undefined,
    operations: rateLimit ? rateLimit.operations : undefined,
    open: () =>
      ((rateLimit && rateLimit.store) || memoryRateLimit()).open({
        logger,
        database: databases.shared,
      }),
  })
  let modules =
    setup || setupModules.length || handlerSources.size
      ? undefined
      : assembleModules(
          configuredModules,
          groups,
          getDatabase,
          logger,
          auth,
          getOptions,
          rateLimiter
        )
  let framework: FrameworkRuntime | undefined
  let startup: Promise<string | undefined> | undefined
  let shutdown: Promise<void> | undefined

  async function closeProviders() {
    const errors: unknown[] = []
    const providers = [
      ...(framework ? [framework] : []),
      rateLimiter,
      ...databases.opened.map(({ connection }) => connection).reverse(),
    ]
    for (const provider of providers) {
      try {
        await provider.close()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length) throw new AggregateError(errors, "App shutdown failed")
  }

  async function startAuth(runners: readonly ModuleRunner[]) {
    if (!authSource || authSource.auth) return
    const { module, options } = authSource
    const runner = runners.find(({ id }) => id === module.id)
    if (!runner) throw new Error(`Missing module runner for ${module.id}`)
    loadedAuth = await loadAuthProvider(
      module,
      options,
      moduleServices(runner),
      runner.logger,
      configuredModules.flatMap(({ id, contract }) =>
        installedPermissions(id, contract.permissions)
      )
    )
  }

  async function assembleRunners() {
    if (modules) return modules

    const registrations: HandlerRegistration[] = [
      ...groups,
      ...((await setup?.({ database: databases.shared, logger })) ?? []),
    ]
    for (const { module, setup } of serverModules) {
      if (!setup) continue
      const connection = getDatabase(module)
      const setupModule = setup as ModuleSetup
      const moduleLogger = logger.child({ moduleId: module.id })
      for (const handlers of await setupModule({
        database: connection,
        logger: moduleLogger,
      })) {
        if (handlers.module !== module) {
          throw new Error(
            `Server setup for ${module.id} returned handlers for another module`
          )
        }
        registrations.push(handlers)
      }
    }
    for (const [module, load] of handlerSources) {
      if (registrations.some((entry) => entry.module === module)) continue
      registrations.push(await loadModuleHandlers(module, load))
    }
    return assembleModules(
      configuredModules,
      registrations,
      getDatabase,
      logger,
      auth,
      getOptions,
      rateLimiter
    )
  }

  /** Drift may be harmless, so it never stops the app from starting. */
  async function warnAboutDrift(migrations: readonly MigrationSet[]) {
    try {
      const drift = await findDrift(databases, migrations)
      if (!drift?.length) return
      logger.warn(
        `Def9: the database differs from its migrations: ${drift.join("; ")}. Something else changed it. See "def9 migrate status".`
      )
    } catch (err) {
      logger.warn(
        "Def9: could not check whether the database matches its migrations.",
        { err }
      )
    }
  }

  async function prepareModules() {
    await databases.open()
    const migrations = await findMigrations(appRoot, config, databases)
    if ((await migrateAtStartup(config, migrations)) === "check") {
      await warnAboutDrift(migrations)
    }
    await rateLimiter.start()
    const runners = await assembleRunners()
    await startAuth(runners)
    return runners
  }

  async function startProviders() {
    try {
      const runners = await prepareModules()

      let address: string | undefined
      if (frameworkProvider) {
        framework = frameworkProvider.create({
          logger,
          allowedOrigins: config.security?.allowedOrigins,
          admin: await mountAdmin(config, appRoot, logger),
          checkHealth: createHealthCheck(
            databases,
            () => shutdown !== undefined
          ),
        })
        frameworkRuntimeSchema.parse(framework)
        await framework.mount(runners)
        address = await framework.start()
        await announceAdmin(config, appRoot, address)
      }
      modules = runners
      return address
    } catch (error) {
      try {
        await closeProviders()
      } catch (cleanupError) {
        throw new AggregateError(
          [error, cleanupError],
          "App startup and cleanup failed"
        )
      }
      throw error
    }
  }

  function startedModules() {
    if (!modules) {
      throw new Error("Start the app before accessing its configured modules")
    }
    return modules
  }

  return {
    logger,
    get modules() {
      return startedModules()
    },
    /**
     * Calls an installed module's operations outside a request. Name the actor
     * first, with `.as(user)` or `.asSystem(reason)`.
     */
    api<Definition extends InstalledIn<Config>>(module: Definition) {
      return createActorApi(module, startedModules())
    },
    start() {
      if (shutdown) {
        return Promise.reject(new Error("The app has been closed"))
      }
      return (startup ??= startProviders())
    },
    close() {
      return (shutdown ??= (async () => {
        try {
          await startup
        } catch {
          // Startup already closed any providers it opened.
          return
        }
        await closeProviders()
      })())
    },
  }
}
