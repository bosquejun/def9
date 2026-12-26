import { z } from "zod"

import type { OperationName } from "../contract/additions.ts"
import {
  moduleSchema,
  parseModuleOptions,
  type Module,
} from "../contract/module.ts"
import { flattenOperations } from "../contract/resource.ts"
import {
  checkEnv,
  envDefinitionSchema,
  type EnvDefinition,
  appEnv,
  databaseEnv,
} from "./env.ts"
import { additionIssues } from "./additions.ts"
import { adminEnv, findAdminSources } from "./admin.ts"
import { bindingIssues, bindingSchema } from "./bindings.ts"
import { listenerIssues, listenerSchema } from "./listeners.ts"
import { loggerAdapterSchema } from "./logger.ts"
import { originSchema } from "./origins.ts"
import {
  authProviderSchema,
  missingAuthProviderMessage,
  type AuthProvider,
} from "./auth.ts"
import {
  operationRateLimitSchema,
  type OperationRateLimit,
} from "../rate-limit/rules.ts"
import { cacheConfigSchema } from "../cache/store.ts"
import { rateLimitProviderSchema } from "../rate-limit/store.ts"
import { idempotencySchema } from "../idempotency/rules.ts"
import { jobProviderSchema } from "../jobs/store.ts"
import {
  appSetupSchema,
  databaseProviderSchema,
  frameworkProviderSchema,
  type AppSetup,
  type DatabaseProvider,
} from "./providers.ts"

export const serverModuleSchema = z
  .strictObject({
    module: moduleSchema,
    options: z
      .unknown()
      .optional()
      .describe(
        "Parsed install options, as returned by calling the module: feedback({ ... })."
      ),
    database: databaseProviderSchema
      .optional()
      .describe(
        "Database provider override for this module. Defaults to the app database."
      ),
    auth: authProviderSchema
      .optional()
      .describe(
        "Auth provider this module supplies to the app. At most one module may supply one."
      ),
    migrations: z
      .literal("app")
      .optional()
      .describe(
        "Use the shared app migration history for this module instead of its bundled migrations."
      ),
    admin: z
      .literal(false)
      .optional()
      .describe("Set false to leave this module's screens out of the admin."),
    adds: z
      .record(z.string(), z.literal(false))
      .optional()
      .describe(
        "Turns off what this module adds to others, by name: { memberLimit: false }. A module that only a turned-off addition names doesn't have to be installed."
      ),
    setup: appSetupSchema
      .optional()
      .describe(
        "Startup hook that returns handlers for this module, in place of its server loader."
      ),
  })
  .describe(
    "A module installed with server options: its auth provider, database override, or handler setup."
  )

export type ServerModule = z.infer<typeof serverModuleSchema>

export function unwrapModule(entry: Module | ServerModule) {
  return "module" in entry ? entry.module : entry
}

/**
 * Resolves a config entry to its module, install options, and whether it
 * supplies the auth provider: directly, or through its `authProvider` loader.
 * A module listed without a call gets its default options.
 */
export function installedModule(entry: Module | ServerModule) {
  const module = unwrapModule(entry)
  const options =
    "module" in entry && "options" in entry
      ? entry.options
      : parseModuleOptions(module)
  const auth: AuthProvider | undefined =
    "module" in entry ? entry.auth : undefined
  const providesAuth = Boolean(auth ?? module.authProvider)
  return { module, options, auth, providesAuth }
}

/** Returns the installed module that supplies the auth provider, if any. */
export function findAuthSource(modules: readonly (Module | ServerModule)[]) {
  for (const entry of modules) {
    const installed = installedModule(entry)
    if (installed.providesAuth) return installed
  }
  return undefined
}

/** Every env declaration in a config: the app's, its providers', and each installed module's. */
export function configEnvDeclarations(config: {
  env?: EnvDefinition
  framework?: { env?: EnvDefinition }
  database?: { env?: EnvDefinition }
  security?: { rateLimit?: false | { store?: { env?: EnvDefinition } } }
  cache?: { store?: { env?: EnvDefinition } }
  jobs?: { store?: { env?: EnvDefinition } }
  modules: readonly (Module | ServerModule)[]
}) {
  const rateLimit = config.security?.rateLimit
  return [
    config.cache?.store?.env,
    config.jobs?.store?.env,
    appEnv,
    databaseEnv,
    adminEnv,
    config.env,
    config.framework?.env,
    config.database?.env,
    rateLimit ? rateLimit.store?.env : undefined,
    ...config.modules.flatMap((entry) => [
      unwrapModule(entry).env,
      "module" in entry ? entry.database?.env : undefined,
    ]),
  ]
}

const securitySchema = z
  .strictObject({
    allowedOrigins: z
      .array(originSchema)
      .readonly()
      .optional()
      .describe(
        "Other origins whose pages may send writes, such as https://admin.example.com. Pages on the app's own origin always may. This does not turn on CORS."
      ),
    rateLimit: z
      .union([
        z.literal(false),
        z.strictObject({
          store: rateLimitProviderSchema
            .optional()
            .describe(
              "Where rate limit counters live. Defaults to memoryRateLimit(), which counts in this process."
            ),
          default: operationRateLimitSchema
            .optional()
            .describe(
              "Limit for every operation that doesn't have its own. Each operation is counted separately. Off unless set."
            ),
          operations: z
            .record(
              z.string(),
              z.union([z.literal(false), operationRateLimitSchema])
            )
            .optional()
            .describe(
              "Limits to set, replace, or turn off with false, by full operation name such as auth.signUp. They win over the contract and the default."
            ),
        }),
      ])
      .optional()
      .describe(
        "Rate limits, which are on by default. Set false to turn all of them off."
      ),
  })
  .describe("App-wide security settings. Every protection is on by default.")

export const jobsSchema = z
  .strictObject({
    store: jobProviderSchema
      .optional()
      .describe(
        "Where queued jobs live. Defaults to memoryJobs(), which loses them when the app stops. Use a database store, such as sqliteJobs(), in production."
      ),
    worker: z
      .boolean()
      .optional()
      .describe(
        "Whether this instance runs jobs and fires schedules. Defaults to true. Set false for instances that only queue them."
      ),
    concurrency: z
      .int()
      .min(1)
      .max(100)
      .optional()
      .describe("How many jobs this instance runs at once. Defaults to 5."),
    pollMs: z
      .int()
      .min(100)
      .max(60_000)
      .optional()
      .describe(
        "How often the worker checks for due jobs and schedules, in milliseconds. Defaults to 1000. Jobs queued in this instance start sooner."
      ),
  })
  .describe(
    "Background jobs: where they are kept and how this instance runs them."
  )

export const appConfigSchema = z
  .strictObject({
    env: envDefinitionSchema
      .optional()
      .describe(
        "Environment variables the app's own config reads, declared with defineEnv()."
      ),
    url: z
      .url({ protocol: /^https?$/ })
      .optional()
      .describe(
        "Public address of the app, such as https://app.example.com, for the links it logs. Defaults to DEF9_APP_URL."
      ),
    framework: frameworkProviderSchema
      .optional()
      .describe(
        "Host framework that mounts the module endpoints and starts the server."
      ),
    logger: loggerAdapterSchema
      .optional()
      .describe(
        "Destination for structured app logs. Defaults to the console."
      ),
    database: databaseProviderSchema
      .optional()
      .describe(
        "Shared database provider used for app migrations and module services."
      ),
    migrations: z
      .enum(["apply", "check"])
      .optional()
      .describe(
        'What startup does with pending migrations: "apply" runs them, "check" refuses to start until "def9 migrate" has. Defaults to DEF9_DATABASE_MIGRATIONS, else "check" when NODE_ENV is production and "apply" otherwise.'
      ),
    security: securitySchema.optional(),
    idempotency: idempotencySchema.optional(),
    cache: cacheConfigSchema.optional(),
    jobs: jobsSchema.optional(),
    listeners: z
      .array(listenerSchema)
      .readonly()
      .optional()
      .describe(
        "The app's reactions to module events, made with on(). Each runs as a background job, on the job store."
      ),
    bindings: z
      .array(bindingSchema)
      .readonly()
      .optional()
      .describe(
        "The app's implementations for the gaps in its modules, made with bind(). One binding per gap."
      ),
    setup: appSetupSchema
      .optional()
      .describe(
        "Optional startup hook for registering handlers across installed modules."
      ),
    modules: z
      .array(z.union([moduleSchema, serverModuleSchema]))
      .readonly()
      .superRefine((modules, context) => {
        const ids = new Set<string>()
        for (const [index, entry] of modules.entries()) {
          const module = unwrapModule(entry)
          if (ids.has(module.id)) {
            context.addIssue({
              code: "custom",
              path: "module" in entry ? [index, "module", "id"] : [index, "id"],
              message: `Duplicate module ID: ${module.id}`,
            })
          }
          ids.add(module.id)
        }
      })
      .describe(
        "Installed modules and optional explicit server registrations. Module IDs must be unique."
      ),
  })
  .describe("Runtime configuration for a Def9 application.")
  .superRefine((config, context) => {
    // Lists every bad variable at once, naming each without its value.
    for (const { name, message } of checkEnv(configEnvDeclarations(config))) {
      context.addIssue({
        code: "custom",
        path: ["env", name],
        message: `Invalid environment variable ${name}: ${message}`,
      })
    }
    const { modules } = config
    for (const { path, message } of additionIssues(modules)) {
      context.addIssue({ code: "custom", path: ["modules", ...path], message })
    }
    for (const { index, message } of bindingIssues(
      modules.map(unwrapModule),
      config.bindings ?? []
    )) {
      context.addIssue({ code: "custom", path: ["bindings", index], message })
    }
    for (const { index, message } of listenerIssues(
      modules.map(unwrapModule),
      config.listeners ?? []
    )) {
      context.addIssue({ code: "custom", path: ["listeners", index], message })
    }
    const rateLimit = config.security?.rateLimit
    const limits = rateLimit ? (rateLimit.operations ?? {}) : {}
    const known = new Set(
      modules
        .map(unwrapModule)
        .flatMap(({ id, contract }) =>
          flattenOperations(contract.operations).map(
            ([name]) => `${id}.${name}`
          )
        )
    )
    for (const name of Object.keys(limits)) {
      if (known.has(name)) continue
      context.addIssue({
        code: "custom",
        path: ["security", "rateLimit", "operations", name],
        message: `Unknown operation ${name}. Use a full name such as auth.signUp.`,
      })
    }
    const providers: { index: number; id: string }[] = []
    for (const [index, entry] of modules.entries()) {
      try {
        const { module, providesAuth } = installedModule(entry)
        if ("module" in entry && entry.migrations === "app" && entry.database)
          throw new Error("App migrations require the shared database")
        if (providesAuth) providers.push({ index, id: module.id })
      } catch (error) {
        context.addIssue({
          code: "custom",
          path: ["modules", index],
          message:
            error instanceof z.ZodError
              ? `Invalid options for module ${unwrapModule(entry).id}: ${z.prettifyError(error)}`
              : error instanceof Error
                ? error.message
                : String(error),
        })
        return
      }
    }
    if (providers.length > 1) {
      context.addIssue({
        code: "custom",
        path: ["modules", providers[1].index, "auth"],
        message: `Modules ${providers[0].id} and ${providers[1].id} both provide an auth provider. Install one auth module.`,
      })
    }
    const tenants = modules
      .map(unwrapModule)
      .filter((module) => module.tenantProvider)
    if (tenants.length > 1) {
      context.addIssue({
        code: "custom",
        path: ["modules"],
        message: `Modules ${tenants[0].id} and ${tenants[1].id} both provide a tenant provider. Install one of them.`,
      })
    }
    if (tenants.length && !providers.length) {
      context.addIssue({
        code: "custom",
        path: ["modules"],
        message: `Module ${tenants[0].id} provides tenants, which need signed-in callers. Install an auth module too, such as auth() from @def9/auth.`,
      })
    }
    const admins = findAdminSources(modules)
    if (admins.length > 1) {
      context.addIssue({
        code: "custom",
        path: ["modules"],
        message: `Modules ${admins[0].id} and ${admins[1].id} both provide an admin app. Install one of them.`,
      })
    }
    if (providers.length) return
    for (const { id, contract } of modules.map(unwrapModule)) {
      for (const [name, operation] of flattenOperations(contract.operations)) {
        if (operation.auth === "public") continue
        context.addIssue({
          code: "custom",
          path: ["modules"],
          message: missingAuthProviderMessage(`${id}.${name}`),
        })
        return
      }
    }
  })

export type AppConfig = z.infer<typeof appConfigSchema>

/** The full name of every operation in the installed modules, such as `auth.signUp`. */
type InstalledOperationName<Entry> = Entry extends { module: infer Definition }
  ? InstalledOperationName<Definition>
  : Entry extends {
        id: infer Id extends string
        contract: { operations: infer Operations }
      }
    ? `${Id}.${OperationName<Operations>}`
    : never

type AdditionName<Definition> = Definition extends { adds: infer Adds }
  ? keyof Adds
  : Module extends Definition
    ? string
    : never

/** Refuses to turn off an addition that the module doesn't have. */
type KnownSwitches<Modules extends AppConfig["modules"]> = {
  [Index in keyof Modules]: Modules[Index] extends {
    module: infer Definition
    adds: infer Switches
  }
    ? {
        adds: {
          [Name in keyof Switches]: Name extends AdditionName<Definition>
            ? false
            : never
        }
      }
    : unknown
}

type Security = NonNullable<AppConfig["security"]>
type RateLimitSettings = Exclude<Security["rateLimit"], false | undefined>

/** The security settings, with operations named from the installed modules. */
type SecurityFor<Modules extends AppConfig["modules"]> = Omit<
  Security,
  "rateLimit"
> & {
  rateLimit?:
    | false
    | (Omit<RateLimitSettings, "operations"> & {
        operations?: {
          [Operation in InstalledOperationName<Modules[number]>]?:
            OperationRateLimit | false
        }
      })
}

type ConfigFor<
  Modules extends AppConfig["modules"],
  Database extends DatabaseProvider | undefined,
> = Omit<AppConfig, "modules" | "database" | "setup" | "security"> & {
  modules: Modules
  database?: Database
  setup?: AppSetup<NoInfer<Database>>
}

/** Validates the installed modules and the providers used when the application starts. */
export function defineConfig<
  const Modules extends AppConfig["modules"],
  const Database extends DatabaseProvider | undefined = undefined,
>(
  definition: ConfigFor<Modules, Database> & {
    modules: KnownSwitches<NoInfer<Modules>>
    security?: SecurityFor<NoInfer<Modules>>
  }
): ConfigFor<Modules, Database> & { security?: Security } {
  appConfigSchema.parse(definition)
  // Handler groups are attached to module instances by reference.
  return definition as ConfigFor<Modules, Database> & { security?: Security }
}
