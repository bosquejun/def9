import { z } from "zod"

import {
  authUserSchema,
  missingAuthProviderMessage,
  operationCallerSchema,
  type AuthProvider,
  type AuthUser,
} from "../app/auth.ts"
import { createLogger, type Logger } from "../app/logger.ts"
import {
  readSessionToken,
  sessionEffectSchema,
  type SessionEffect,
} from "../app/session.ts"
import {
  AppError,
  PublicAppError,
  getErrorDefinition,
  type ErrorDefinition,
} from "../contract/errors.ts"
import { Page } from "../data/pagination.ts"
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
import { installedPermissions } from "../contract/permissions.ts"
import { listOperations } from "../contract/listing.ts"
import type { Operation } from "../contract/operations.ts"
import {
  actorLogFields,
  createModuleApi,
  internalsOf,
  systemContext,
  registerRunner,
  userContext,
  type InvocationContext,
  type InvokeResult,
  type InvokeSuccess,
  type UseApi,
} from "./api.ts"
import { createRateLimiter, type RateLimiter } from "../rate-limit/limiter.ts"
import { RateLimitError } from "../rate-limit/rules.ts"
import { createServiceResolver } from "./services.ts"
import type { Binding } from "../app/bindings.ts"
import { ExtensionFailedError } from "../contract/extensions.ts"
import { resolveExtensions } from "./extensions.ts"
import type { JobQueue, RegisteredJob } from "../jobs/queue.ts"
import type { EventBus } from "./events.ts"
import { parseJobs } from "./handlers.ts"
import { parseHandlers, type Handler, type HandlerGroup } from "./handlers.ts"
import type { ResolvedTenant, TenantProvider } from "../app/tenant.ts"
import { createTenancy } from "./tenancy.ts"
import { createResourceHandlers, PolicyDenied } from "./resources.ts"

const invocationOptionsSchema = z.strictObject({
  requestId: z.string().min(1).optional(),
})

/** Runs a module's handlers in process with the same input and output validation used by the REST adapter. */
export function createModuleRunner<const Definition extends Module>(
  module: Definition,
  ...groups: HandlerGroup<NoInfer<Definition>>[]
) {
  return buildModuleRunner(module, groups, createLogger())
}

function buildModuleRunner(
  module: Module,
  groups: readonly HandlerRegistration[],
  appLogger: Logger,
  getDatabase?: () => DatabaseConnection | undefined,
  authProvider?: AuthProvider,
  options: unknown = parseModuleOptions(module),
  getRunners?: () => readonly object[],
  rateLimiter: RateLimiter = createRateLimiter({ logger: appLogger }),
  bindings: readonly Binding[] = [],
  getJobs?: () => JobQueue | undefined,
  getEvents?: () => EventBus | undefined,
  tenantProvider?: TenantProvider
) {
  const { id, contract } = moduleSchema.parse(module)
  const logger = appLogger.child({ moduleId: id })
  const listing = listOperations(id, contract)
  const createServiceContext = createServiceResolver(
    module,
    logger,
    rateLimiter.forModule(id),
    getDatabase,
    options,
    resolveExtensions(module, groups, bindings),
    getJobs,
    getEvents
  )
  const registered = new Set<string>()
  const handlers = new Map<
    string,
    { handler: Handler<Operation>; policyCanDeny?: boolean }
  >()

  async function isPermitted(
    user: AuthUser | null,
    permission: string,
    tenant?: ResolvedTenant
  ) {
    if (!user || !authProvider) return false
    const name = `${id}:${permission}` as const
    return (
      (await authProvider.hasPermission(
        user,
        name,
        permissionScope(tenant)
      )) === true
    )
  }

  const { tenantFor, permissionScope } = createTenancy(
    tenantProvider,
    authProvider
  )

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
        isPermitted,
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

  function rateLimited({ retryAfterMs }: RateLimitError) {
    return { kind: "rate_limited", retryAfterMs } as const
  }

  function operationRateLimit(name: string) {
    const declared = listing.operationDefinition(name)?.rateLimit
    return rateLimiter.operationLimit(id, name, declared)
  }

  /** Runs one operation for a resolved caller. Every entry point ends here. */
  async function execute(
    name: string,
    input: unknown,
    context: InvocationContext
  ): Promise<InvokeResult> {
    const operation = operations.get(name)
    if (!operation) return { kind: "not_found" }

    const { definition, handler } = operation
    const { authUser, actor, requestId } = context
    const operationLogger = logger.child({
      operation: name,
      ...(requestId === undefined ? {} : { requestId }),
      ...actorLogFields(actor),
    })
    const access = definition.auth
    if (access !== "public" && !authUser) {
      return { kind: "unauthenticated" } as const
    }
    const scoped = await tenantFor(definition, context)
    if ("kind" in scoped) return scoped
    const { tenant } = scoped
    if (
      typeof access !== "string" &&
      !(await isPermitted(authUser, access.name, tenant))
    ) {
      return { kind: "forbidden" } as const
    }
    // Checked after access, so a refused caller learns nothing about the input.
    const parsed = await definition.input.safeParseAsync(input)
    if (!parsed.success) {
      return { kind: "invalid_input", issues: parsed.error.issues } as const
    }
    let effect: { session: SessionEffect } | undefined
    const session = Object.freeze({
      token: context.token,
      set(token: string, options: { expiresAt: string }) {
        effect = {
          session: sessionEffectSchema.parse({ token, ...options }),
        }
      },
      clear() {
        effect = { session: null }
      },
    })
    // Nested calls run in the same tenant.
    const nested = tenant ? { ...context, tenant } : context
    // A nested call's session change reaches this operation's transport.
    const api: UseApi = (target) =>
      createModuleApi(target, getRunners?.() ?? [runner], nested, (session) => {
        effect = { session }
      })
    let result: unknown
    try {
      result = await handler({
        authUser,
        async grantedPermissions() {
          if (!authUser || !authProvider) return []
          const scope = permissionScope(tenant)
          const granted: string[] = []
          for (const entry of getRunners?.() ?? [runner]) {
            const { id, contract } = internalsOf(entry).module
            for (const { name } of installedPermissions(
              id,
              contract.permissions
            )) {
              if (
                (await authProvider.hasPermission(authUser, name, scope)) ===
                true
              )
                granted.push(name)
            }
          }
          return granted
        },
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
    } catch (failure) {
      if (failure instanceof PolicyDenied) return { kind: "forbidden" } as const
      if (failure instanceof RateLimitError) return rateLimited(failure)
      if (failure instanceof ExtensionFailedError) {
        operationLogger.error(failure.message, {
          extension: failure.extension,
          err: failure.cause,
        })
        return {
          kind: "extension_failed",
          extension: failure.extension,
        } as const
      }
      if (!(failure instanceof AppError)) throw failure
      const error = operation.errors.get(failure.code)
      if (!error) throw failure

      const details = await (error.details ?? z.undefined()).parseAsync(
        failure.details
      )
      return {
        kind: "operation_error",
        code: failure.code,
        message:
          failure instanceof PublicAppError ? failure.message : error.message,
        errorKind: error.kind,
        ...(details === undefined ? {} : { details }),
      } as const
    }
    if ("paginate" in definition && definition.paginate) {
      if (!(result instanceof Page)) {
        throw new Error(`Paginated operation ${id}.${name} must return page()`)
      }
      return {
        kind: "success",
        data: await definition.output.parseAsync(result.data),
        meta: { pagination: result.pagination },
        ...effect,
      } as InvokeSuccess
    }
    return {
      kind: "success",
      data: await definition.output.parseAsync(result),
      ...effect,
    } as InvokeSuccess
  }

  const runner = {
    ...listing,
    logger,
    singularName: contract.naming?.singular ?? id,
    authEnabled: authProvider !== undefined,
    /** Whether the module declares extension points, so its operations can answer EXTENSION_FAILED. */
    hasExtensionPoints: Object.keys(contract.extensionPoints ?? {}).length > 0,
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
      const { requestId } = invocationOptionsSchema.parse(options ?? {})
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
      return execute(name, input, {
        ...userContext(authUser),
        requestId,
        ip,
        userAgent: credentials?.userAgent,
        requestedTenant: credentials?.tenant,
        token: readSessionToken(credentials?.cookie, credentials?.secure),
      })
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
        run(input, { attempt, signal }) {
          const context = systemContext(`job:${name}`)
          const jobLogger = logger.child({
            job: name,
            attempt,
            ...actorLogFields(context.actor),
          })
          const api: UseApi = (target) =>
            createModuleApi(target, getRunners?.() ?? [runner], context)
          return definition.run({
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
    services: createServiceContext.module,
    jobs,
    execute,
  })
  return runner
}

/** The module-lifetime service scope of a runner that assembleModules built. */
export function moduleServices(runner: object) {
  return internalsOf(runner).services
}

/** The jobs every runner registered. */
export function registeredJobs(runners: readonly object[]) {
  return runners.flatMap((runner) => internalsOf(runner).jobs)
}

export type ModuleRunner = ReturnType<typeof createModuleRunner>
export type ModuleSetup = AppSetup<DatabaseProvider | undefined>

export function assembleModules(
  configuredModules: readonly Module[],
  groups: readonly HandlerRegistration[],
  getDatabase: (module: Module) => DatabaseConnection | undefined,
  logger: Logger,
  auth?: AuthProvider,
  getOptions: (module: Module) => unknown = parseModuleOptions,
  rateLimiter: RateLimiter = createRateLimiter({ logger }),
  bindings: readonly Binding[] = [],
  getJobs?: () => JobQueue | undefined,
  getEvents?: () => EventBus | undefined,
  tenant?: TenantProvider
) {
  const registrations = new Map<Module, HandlerRegistration[]>()
  for (const module of configuredModules) {
    registrations.set(module, [])
  }

  for (const group of groups) {
    const moduleGroups = registrations.get(group.module)
    if (!moduleGroups) {
      throw new Error(
        `Module ${group.module.id} is missing from the app config`
      )
    }
    moduleGroups.push(group)
  }

  const runners: readonly ModuleRunner[] = Object.freeze(
    Array.from(registrations, ([module, moduleGroups]) =>
      buildModuleRunner(
        module,
        moduleGroups,
        logger,
        () => getDatabase(module),
        auth,
        getOptions(module),
        () => runners,
        rateLimiter,
        bindings,
        getJobs,
        getEvents,
        tenant
      )
    )
  )
  return runners
}
