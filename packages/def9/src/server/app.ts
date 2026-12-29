import { enabledAdditions } from "../app/additions.ts"
import type { AuthCredentials, AuthProvider } from "../app/auth.ts"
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
  jobsSchema,
  findAuthSource,
  installedModule,
  unwrapModule,
  type AppConfig,
  type ServerModule,
} from "../app/config.ts"
import { publicFilesSchema, type Module } from "../contract/module.ts"
import { installedPermissions } from "../contract/permissions.ts"
import { createCache } from "../cache/cache.ts"
import { memoryCache } from "../cache/store.ts"
import { createRateLimiter } from "../rate-limit/limiter.ts"
import { memoryRateLimit } from "../rate-limit/store.ts"
import { windowMs } from "../rate-limit/rules.ts"
import { cleanupJobs } from "../idempotency/cleanup.ts"
import { defaultKeepFor } from "../idempotency/rules.ts"
import { createJobQueue } from "../jobs/queue.ts"
import { listenerJobs, type EventBus } from "./events.ts"
import { memoryJobs } from "../jobs/store.ts"
import { deferredAuthProvider, loadAuthProvider } from "./auth-provider.ts"
import {
  deferredTenantProvider,
  loadTenantProvider,
} from "./tenant-provider.ts"
import type { TenantProvider } from "../app/tenant.ts"
import { announceAdmin, findAdminLinks, mountAdmin } from "./admin/index.ts"
import { announceSites, mountSites } from "./sites/index.ts"
import { findHandlerSources, loadModuleHandlers } from "./discovery.ts"
import { fillSearchText } from "./search-backfill.ts"
import { createActorApi } from "./api.ts"
import { resolveCaller, type CallerOptions } from "./caller.ts"
import type { HandlerGroup } from "./handlers.ts"
import {
  assembleModules,
  moduleServices,
  registeredJobs,
  type AppParts,
} from "./assemble.ts"
import type { ModuleRunner, ModuleSetup } from "./runner.ts"
import { startUsage } from "./usage.ts"

type ConfiguredHandlerGroup<Entry> = Entry extends {
  module: infer Definition extends Module
}
  ? HandlerGroup<Definition>
  : Entry extends Module
    ? HandlerGroup<Entry>
    : never

/** The modules an app installed, which its code may call. */
export type InstalledModule<Config extends AppConfig> =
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
  const { framework: configured } = config
  const outerFramework =
    configured && "startsDef9" in configured ? configured : undefined
  const frameworkProvider =
    configured && "create" in configured ? configured : undefined
  const authSource = findAuthSource(config.modules)
  // A module's authProvider loader runs at startup, once its services exist.
  let loadedAuth: AuthProvider | undefined
  const auth =
    authSource && (authSource.auth ?? deferredAuthProvider(() => loadedAuth))
  // Installing a module with a tenant provider makes the app multi-tenant.
  const tenantSource = config.modules
    .map((entry) => installedModule(entry))
    .find(({ module }) => module.tenantProvider)
  let loadedTenant: TenantProvider | undefined
  const tenant = tenantSource && deferredTenantProvider(() => loadedTenant)
  const moduleOptions = new Map(
    config.modules.map((entry) => {
      const { module, options } = installedModule(entry)
      return [module, options] as const
    })
  )
  const additions = new Map(
    config.modules.map(
      (entry) => [unwrapModule(entry), enabledAdditions(entry)] as const
    )
  )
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
  const cache = createCache({
    logger,
    prefix: config.cache?.prefix,
    open: () =>
      (config.cache?.store ?? memoryCache()).open({
        logger,
        database: databases.shared,
      }),
  })
  const jobSettings = jobsSchema.parse(config.jobs ?? {})
  const jobs = createJobQueue({
    provider: jobSettings.store ?? memoryJobs(),
    logger,
    getDatabase: () => databases.shared,
    worker: jobSettings.worker ?? true,
    concurrency: jobSettings.concurrency ?? 5,
    pollMs: jobSettings.pollMs ?? 1_000,
  })
  const events: EventBus = { listeners: config.listeners ?? [], queue: jobs }
  const parts: AppParts = {
    logger,
    getDatabase,
    getOptions: (module) => moduleOptions.get(module),
    getAdditions: (module) => additions.get(module) ?? [],
    auth,
    tenant,
    rateLimiter,
    cache,
    bindings: config.bindings,
    getJobs: () => jobs,
    getEvents: () => events,
    keepAnswersMs: windowMs(config.idempotency?.keepFor ?? defaultKeepFor),
  }
  let modules =
    setup || setupModules.length || handlerSources.size
      ? undefined
      : assembleModules(configuredModules, groups, parts)
  let framework: FrameworkRuntime | undefined
  let startup: Promise<string | undefined> | undefined
  let shutdown: Promise<void> | undefined
  let usage: Awaited<ReturnType<typeof startUsage>> | undefined

  async function closeProviders() {
    const errors: unknown[] = []
    const providers = [
      ...(framework ? [framework] : []),
      // Stops running jobs before the databases they use close.
      jobs,
      rateLimiter,
      cache,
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
      ),
      tenantSource !== undefined,
      await findAdminLinks(config),
      frameworkProvider?.developToken
    )
  }

  async function startTenants(runners: readonly ModuleRunner[]) {
    if (!tenantSource) return
    const { module, options } = tenantSource
    const runner = runners.find(({ id }) => id === module.id)
    if (!runner) throw new Error(`Missing module runner for ${module.id}`)
    loadedTenant = await loadTenantProvider(
      module,
      options,
      moduleServices(runner),
      runner.logger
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
    return assembleModules(configuredModules, registrations, parts)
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
    const mode = await migrateAtStartup(config, migrations)
    if (mode === "check" && !frameworkProvider?.onDemand) {
      await warnAboutDrift(migrations)
    }
    await rateLimiter.start()
    await cache.start()
    const runners = await assembleRunners()
    await startAuth(runners)
    await startTenants(runners)
    await fillSearchText(configuredModules, getDatabase)
    jobs.register([
      ...registeredJobs(runners),
      ...listenerJobs(
        events.listeners,
        configuredModules,
        () => runners,
        logger
      ),
      ...cleanupJobs(configuredModules, getDatabase),
    ])
    await jobs.start()
    return runners
  }

  async function startProviders() {
    try {
      const runners = await prepareModules()

      let address: string | undefined
      if (frameworkProvider) {
        const adminSource = configuredModules.find((module) => module.adminApp)
        const appearance = adminSource?.publicAppearance?.(
          moduleOptions.get(adminSource)
        )
        framework = frameworkProvider.create({
          logger,
          allowedOrigins: config.security?.allowedOrigins,
          cors: config.security?.cors,
          publicFiles: (
            await Promise.all(
              configuredModules.map(async (module) =>
                publicFilesSchema.parse(
                  (await module.publicFiles?.(
                    moduleOptions.get(module),
                    appearance
                  )) ?? []
                )
              )
            )
          ).flat(),
          admin: frameworkProvider.onDemand
            ? undefined
            : await mountAdmin(config, appRoot, logger),
          sites: frameworkProvider.onDemand
            ? undefined
            : await mountSites(config, appRoot, logger),
          checkHealth: createHealthCheck(
            databases,
            () => shutdown !== undefined
          ),
        })
        frameworkRuntimeSchema.parse(framework)
        await framework.mount(runners)
        address = await framework.start()
        if (!frameworkProvider.onDemand) {
          await announceAdmin(config, appRoot, address)
          await announceSites(config, appRoot, address)
          usage = await startUsage(config, appRoot, runners, logger)
        }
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

  function start() {
    if (shutdown) {
      return Promise.reject(new Error("The app has been closed"))
    }
    if (outerFramework) {
      const { name, commands } = outerFramework
      return Promise.reject(
        new Error(
          `${name} starts this app, so Def9 can't. Use ${commands}. A script that needs the app without a server can leave the framework out: createApp({ ...config, framework: undefined }).`
        )
      )
    }
    return (startup ??= startProviders())
  }

  function close() {
    return (shutdown ??= (async () => {
      try {
        await startup
      } catch {
        // Startup already closed any providers it opened.
        return
      }
      // Reads the admin's choice, so the database has to be open.
      await usage?.close()
      await closeProviders()
    })())
  }

  async function run() {
    async function stop() {
      try {
        await close()
        process.exit()
      } catch (err) {
        logger.error("Def9 shutdown failed", { err })
        process.exit(1)
      }
    }
    // Before starting, so a signal that arrives during startup closes the app
    // too. A second one finds no listener, and ends the process at once.
    process.once("SIGINT", stop)
    process.once("SIGTERM", stop)

    const address = await start()
    if (address !== undefined) {
      logger.info(`Def9 API listening at ${address}`, { address })
    }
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
    api<Definition extends InstalledModule<Config>>(module: Definition) {
      return createActorApi(module, startedModules())
    },
    /**
     * Resolves who sent a request, for a host that calls operations as them
     * without going through its endpoints.
     */
    caller(credentials: AuthCredentials, options?: CallerOptions) {
      return resolveCaller(startedModules(), auth, credentials, options)
    },
    /** The app's background jobs. Start the app first. */
    jobs: Object.freeze({
      /**
       * Runs every job that is due, and those that become due meanwhile,
       * and resolves with how many tries it made. `now` stands in for the
       * current time when it checks schedules and due times.
       */
      run(options?: { now?: Date }) {
        startedModules()
        return jobs.run(options)
      },
    }),
    /**
     * Starts the app and resolves with its address. Whoever calls it stops the
     * app with `close()`, so use it in tests and scripts.
     */
    start,
    /** Finishes the work in progress and closes everything the app opened. */
    close,
    /**
     * Starts the app as this process's server. On SIGINT or SIGTERM it closes
     * the app and exits the process, so use it only in a server entry.
     */
    run,
  }
}
