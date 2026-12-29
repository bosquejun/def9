import { z } from "zod"

import {
  authUserSchema,
  missingAuthProviderMessage,
  operationCallerSchema,
  type AuthProvider,
  type AuthUser,
} from "../app/auth.ts"
import { createLogger, type Logger } from "../app/logger.ts"
import { readSessionToken } from "../app/session.ts"
import {
  AppError,
  getErrorDefinition,
  type ErrorDefinition,
} from "../contract/errors.ts"
import type {
  AppSetup,
  DatabaseConnection,
  DatabaseProvider,
  HandlerRegistration,
} from "../app/providers.ts"
import {
  moduleSchema,
  parseModuleOptions,
  type Module,
} from "../contract/module.ts"
import { listOperations } from "../contract/listing.ts"
import type { Operation } from "../contract/operations.ts"
import {
  installedPermissions,
  type InstalledPermission,
  type Permission,
} from "../contract/permissions.ts"
import {
  actorLogFields,
  createModuleApi,
  internalsOf,
  systemContext,
  registerRunner,
  userContext,
  type InvocationContext,
  type InvokeResult,
  type UseApi,
} from "./api.ts"
import { createCache, type Cache } from "../cache/cache.ts"
import { createRateLimiter, type RateLimiter } from "../rate-limit/limiter.ts"
import { RateLimitError, windowMs } from "../rate-limit/rules.ts"
import {
  defaultKeepFor,
  idempotencyKeySchema,
  isIdempotent,
} from "../idempotency/rules.ts"
import { runOnce } from "../idempotency/run.ts"
import { createServiceResolver } from "./services.ts"
import type { Binding } from "../app/bindings.ts"
import { runSteps, type Step } from "./additions.ts"
import { resolveGaps } from "./gaps.ts"
import type { JobQueue, RegisteredJob } from "../jobs/queue.ts"
import type { EventBus } from "./events.ts"
import { parseJobs } from "./handlers.ts"
import { parseHandlers, type Handler, type HandlerGroup } from "./handlers.ts"
import type { ResolvedTenant, TenantProvider } from "../app/tenant.ts"
import { operationGrants } from "./grants.ts"
import { createSessionChanges, rateLimited, runHandler } from "./outcome.ts"
import { createPermits } from "./permits.ts"
import { createTenancy } from "./tenancy.ts"
import { createResourceHandlers } from "./resources/index.ts"

const invocationOptionsSchema = z.strictObject({
  requestId: z.string().min(1).optional(),
  idempotencyKey: z
    .string()
    .optional()
    .describe(
      "The Idempotency-Key header: the caller's name for this request, so sending it again gets the first answer."
    ),
})

/** Runs a module's handlers in process with the same input and output validation used by the REST adapter. */
export function createModuleRunner<const Definition extends Module>(
  module: Definition,
  ...groups: HandlerGroup<NoInfer<Definition>>[]
) {
  return buildModuleRunner(module, groups, { logger: createLogger() })
}

/** What a runner gets from its app. One that runs on its own needs only a logger. */
export type RunnerParts = {
  logger: Logger
  getDatabase?: () => DatabaseConnection | undefined
  auth?: AuthProvider
  tenant?: TenantProvider
  /** The module's parsed install options. */
  options?: unknown
  /** The runners of every installed module, this one included. */
  getRunners?: () => readonly object[]
  /** What installed modules add before an operation, by its full name. */
  getSteps?: (operation: string) => readonly Step[] | undefined
  /** Whether any installed module keeps data in a tenant. */
  tenantHasData?: (tenant: string) => Promise<boolean>
  rateLimiter?: RateLimiter
  cache?: Cache
  bindings?: readonly Binding[]
  getJobs?: () => JobQueue | undefined
  getEvents?: () => EventBus | undefined
  /** How long the answer to a request with an idempotency key is kept. */
  keepAnswersMs?: number
}

export function buildModuleRunner(
  module: Module,
  groups: readonly HandlerRegistration[],
  {
    logger: appLogger,
    getDatabase,
    auth: authProvider,
    tenant: tenantProvider,
    options = parseModuleOptions(module),
    getRunners,
    getSteps,
    tenantHasData = async () => false,
    rateLimiter = createRateLimiter({ logger: appLogger }),
    cache = createCache({ logger: appLogger }),
    bindings,
    getJobs,
    getEvents,
    keepAnswersMs = windowMs(defaultKeepFor),
  }: RunnerParts
) {
  const { id, contract } = moduleSchema.parse(module)
  const logger = appLogger.child({ moduleId: id })
  const listing = listOperations(id, contract)
  const createServiceContext = createServiceResolver(
    module,
    logger,
    rateLimiter.forModule(id),
    cache,
    getDatabase,
    options,
    resolveGaps(module, groups, bindings),
    getJobs,
    getEvents
  )
  const declared = new Map(
    installedPermissions(id, contract.permissions).map((permission) => [
      permission.name,
      permission,
    ])
  )
  const registered = new Set<string>()
  const handlers = new Map<
    string,
    { handler: Handler<Operation>; policyCanDeny?: boolean }
  >()

  const { tenantFor, permissionScope } = createTenancy(
    tenantProvider,
    authProvider
  )
  const { isPermitted, admitsVisitor } = createPermits({
    auth: authProvider,
    tenants: tenantProvider,
    permissionScope,
  })
  /** The module's own permission, as its contract declares it. */
  function installed(permission: Permission): InstalledPermission {
    const name = `${id}:${permission.name}` as const
    return declared.get(name) ?? { ...permission, visitors: undefined, name }
  }

  for (const group of groups) {
    if (group.module !== module) {
      throw new Error(`Expected handlers defined for module ${id}`)
    }
    for (const [name, entry] of parseHandlers(module, group.handlers)) {
      if (registered.has(name)) {
        throw new Error(`Duplicate handler for ${id}.${name}`)
      }
      registered.add(name)
      if (entry.kind === "operation") {
        handlers.set(name, { handler: entry.handler })
        continue
      }
      for (const [operation, handler] of createResourceHandlers(
        module,
        name,
        entry.resource,
        (user, permission, tenant) =>
          isPermitted(user, installed(permission), tenant),
        logger
      )) {
        handlers.set(operation, handler)
      }
    }
  }

  const operations = new Map<
    string,
    {
      definition: Operation
      handler: Handler<Operation>
      policyCanDeny?: boolean
      errors: ReadonlyMap<string, ErrorDefinition>
    }
  >()
  for (const name of listing.operationNames) {
    const definition = listing.operationDefinition(name)
    if (!definition) continue
    if (definition.auth !== "public" && !authProvider) {
      throw new Error(missingAuthProviderMessage(`${id}.${name}`))
    }
    const registration = handlers.get(name)
    if (!registration) {
      throw new Error(`Missing handler for ${id}.${name}`)
    }
    const errors = new Map<string, ErrorDefinition>()
    for (const code of definition.errors ?? []) {
      const error = getErrorDefinition(code, contract.errors)
      if (error) errors.set(code, error)
    }
    operations.set(name, { definition, ...registration, errors })
  }

  function operationRateLimit(name: string) {
    const declared = listing.operationDefinition(name)?.rateLimit
    return rateLimiter.operationLimit(id, name, declared)
  }

  /**
   * Runs one operation for a resolved caller. Every entry point ends here. Only
   * a request passes an idempotency key, so calls between modules ignore it.
   */
  async function execute(
    name: string,
    input: unknown,
    context: InvocationContext,
    idempotencyKey?: string
  ): Promise<InvokeResult> {
    const operation = operations.get(name)
    if (!operation) return { kind: "not_found" }

    const { definition, handler, errors } = operation
    const { authUser, actor, requestId } = context
    const fullName = `${id}.${name}`
    const operationLogger = logger.child({
      operation: name,
      ...(requestId === undefined ? {} : { requestId }),
      ...actorLogFields(actor),
    })
    const access = definition.auth
    const needed = typeof access === "string" ? undefined : installed(access)
    if (
      access !== "public" &&
      !authUser &&
      !(await admitsVisitor(definition, needed, context))
    ) {
      return { kind: "unauthenticated" } as const
    }
    const scoped = await tenantFor(definition, context)
    if ("kind" in scoped) return scoped
    const { tenant } = scoped
    if (needed && authUser && !(await isPermitted(authUser, needed, tenant))) {
      return { kind: "forbidden" } as const
    }
    const idempotent = isIdempotent(definition)
    if (idempotencyKey !== undefined) {
      if (!idempotent) return { kind: "idempotency_not_supported" } as const
      if (!idempotencyKeySchema.safeParse(idempotencyKey).success) {
        return { kind: "idempotency_key_invalid" } as const
      }
    }
    // Checked after access, so a refused caller learns nothing about the input.
    const parsed = await definition.input.safeParseAsync(input)
    if (!parsed.success) {
      return { kind: "invalid_input", issues: parsed.error.issues } as const
    }
    const { session, change, effect } = createSessionChanges(
      context.token,
      idempotent
        ? `Operation ${fullName} is idempotent, so its answer is stored. It can't change the session, because that would store a session token.`
        : undefined
    )
    // Nested calls run in the same tenant.
    const nested = tenant ? { ...context, tenant } : context
    // A nested call's session change reaches this operation's transport.
    const api: UseApi = (target) =>
      createModuleApi(target, getRunners?.() ?? [runner], nested, change)

    const answer = () =>
      runHandler(
        { name: fullName, definition, errors, logger: operationLogger },
        () =>
          handler({
            authUser,
            ...operationGrants({
              auth: authProvider,
              user: authUser,
              tenant,
              tenants: tenantProvider,
              permissionScope,
              isPermitted,
              installed,
              modules: () =>
                (getRunners?.() ?? [runner]).map(
                  (entry) => internalsOf(entry).module
                ),
            }),
            tenantHasData,
            input: parsed.data,
            logger: operationLogger,
            session,
            use: createServiceContext(operationLogger, api, tenant),
            api,
            actor,
            ip: context.ip,
            userAgent: context.userAgent,
            tenant,
            error: (code: string, details?: unknown) =>
              new AppError(code, code, details),
          })
      )
    const steps = getSteps?.(fullName)
    // A repeat that gets a stored answer comes no further than runOnce(), so
    // no extension can refuse it any more.
    const run = steps
      ? async () =>
          (await runSteps(
            steps,
            { input: parsed.data, context: nested, tenant },
            operationLogger
          )) ?? answer()
      : answer
    if (idempotencyKey === undefined) {
      const result = await run()
      return result.kind === "success" ? { ...result, ...effect() } : result
    }

    const connection = getDatabase?.()
    if (!connection) {
      throw new Error(`Operation ${fullName} needs a database to be idempotent`)
    }
    return runOnce(
      {
        connection,
        keepMs: keepAnswersMs,
        key: idempotencyKey,
        actor,
        tenant,
        operation: fullName,
        input,
        onUnsaved: (err) =>
          operationLogger.error(
            "Could not store the answer for an Idempotency-Key",
            { err }
          ),
      },
      run
    )
  }

  const runner = {
    ...listing,
    logger,
    singularName: contract.naming?.singular ?? id,
    authEnabled: authProvider !== undefined,
    /** Whether the module declares gaps, so its operations can answer GAP_FAILED. */
    hasGaps: Object.keys(contract.gaps ?? {}).length > 0,
    /** Whether an extension runs before the operation, so it can answer EXTENSION_REFUSED or EXTENSION_FAILED. */
    operationExtended(name: string) {
      return (getSteps?.(`${id}.${name}`) ?? []).length > 0
    },
    /** Whether the operation can answer FORBIDDEN, by permission or by policy. */
    operationCanForbid(name: string) {
      const operation = operations.get(name)
      return (
        typeof operation?.definition.auth === "object" ||
        operation?.policyCanDeny === true
      )
    },
    /** Whether the app has a tenant provider, so callers name a tenant. */
    tenantEnabled: tenantProvider !== undefined,
    /** Whether the operation runs inside a tenant. */
    operationTenant(name: string) {
      const operation = operations.get(name)
      return operation?.definition.tenant
    },
    /** The limit on requests to the operation, with the app's override applied. */
    operationRateLimit,
    operationErrors(name: string) {
      return operations.get(name)?.errors
    },
    async invoke(
      name: string,
      input: unknown,
      caller?: z.input<typeof operationCallerSchema>,
      options?: z.input<typeof invocationOptionsSchema>
    ): Promise<InvokeResult> {
      if (!operations.has(name)) return { kind: "not_found" } as const
      const { requestId, idempotencyKey } = invocationOptionsSchema.parse(
        options ?? {}
      )
      const context = operationCallerSchema.parse(caller)
      const credentials =
        context && "credentials" in context ? context.credentials : undefined
      const ip = credentials?.ip
      const limit = credentials && operationRateLimit(name)
      let authUser: AuthUser | null = null
      try {
        if (limit?.by === "ip") {
          // Counted first, so a refused request costs no credential check.
          await rateLimiter.limitOperation(id, name, limit, { ip, authUser })
        }
        if (context && "authUser" in context) {
          authUser = context.authUser
        } else if (context && authProvider) {
          authUser = authUserSchema
            .nullable()
            .parse(await authProvider.resolve(context.credentials))
        }
        if (limit && limit.by !== "ip") {
          await rateLimiter.limitOperation(id, name, limit, { ip, authUser })
        }
      } catch (failure) {
        if (failure instanceof RateLimitError) return rateLimited(failure)
        throw failure
      }
      return execute(
        name,
        input,
        {
          ...userContext(authUser),
          requestId,
          ip,
          userAgent: credentials?.userAgent,
          requestedTenant: credentials?.tenant,
          token: readSessionToken(credentials?.cookie, credentials?.secure),
        },
        idempotencyKey
      )
    },
  }
  const jobs: RegisteredJob[] = []
  for (const group of groups) {
    for (const [key, definition] of Object.entries(
      parseJobs(module, group.jobs)
    )) {
      const name = `${id}.${key}`
      if (
        jobs.some((job) => job.name === name || job.definition === definition)
      ) {
        throw new Error(`Job ${name} is registered more than once`)
      }
      jobs.push({
        name,
        definition,
        run(input, { id, attempt, signal }) {
          const context = systemContext(`job:${name}`)
          const jobLogger = logger.child({
            job: name,
            attempt,
            ...actorLogFields(context.actor),
          })
          const api: UseApi = (target) =>
            createModuleApi(target, getRunners?.() ?? [runner], context)
          return definition.run({
            id,
            input,
            attempt,
            signal,
            logger: jobLogger,
            use: createServiceContext(jobLogger, api),
            api,
          })
        },
      })
    }
  }

  registerRunner(runner, {
    module,
    services: createServiceContext,
    jobs,
    execute,
  })
  return runner
}

export type ModuleRunner = ReturnType<typeof createModuleRunner>
export type ModuleSetup = AppSetup<DatabaseProvider | undefined>
