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
import { pluralName } from "../data/naming.ts"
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
import type { Operation } from "../contract/operations.ts"
import { flattenOperations } from "../contract/resource.ts"
import {
  actorLogFields,
  createModuleApi,
  internalsOf,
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
import { parseHandlers, type Handler, type HandlerGroup } from "./handlers.ts"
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
  rateLimiter: RateLimiter = createRateLimiter({ logger: appLogger })
) {
  const { id, contract } = moduleSchema.parse(module)
  const logger = appLogger.child({ moduleId: id })
  const collectionName = contract.naming?.plural ?? pluralName(id)

  function featureOf(operation: string) {
    const [key] = operation.split(".")
    return Object.entries(contract.features ?? {}).find(([, { operations }]) =>
      operations.includes(key)
    )
  }
  const createServiceContext = createServiceResolver(
    module,
    logger,
    rateLimiter.forModule(id),
    getDatabase,
    options
  )
  const definitions = new Map(flattenOperations(contract.operations))
  const registered = new Set<string>()
  const handlers = new Map<
    string,
    { handler: Handler<Operation>; policyCanDeny?: boolean }
  >()

  async function isPermitted(user: AuthUser | null, permission: string) {
    if (!user || !authProvider) return false
    const name = `${id}:${permission}` as const
    return (await authProvider.hasPermission(user, name)) === true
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
  for (const [name, definition] of definitions) {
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
    const declared = definitions.get(name)?.rateLimit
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
    if (
      typeof access !== "string" &&
      !(await isPermitted(authUser, access.name))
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
    // A nested call's session change reaches this operation's transport.
    const api: UseApi = (target) =>
      createModuleApi(
        target,
        getRunners?.() ?? [runner],
        context,
        (session) => {
          effect = { session }
        }
      )
    let result: unknown
    try {
      result = await handler({
        authUser,
        input: parsed.data,
        logger: operationLogger,
        session,
        use: createServiceContext(operationLogger, api),
        api,
        actor,
        ip: context.ip,
        error: (code: string, details?: unknown) =>
          new AppError(code, code, details),
      })
    } catch (failure) {
      if (failure instanceof PolicyDenied) return { kind: "forbidden" } as const
      if (failure instanceof RateLimitError) return rateLimited(failure)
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
    id,
    logger,
    collectionName,
    singularName: contract.naming?.singular ?? id,
    apiBaseSegment: contract.api?.baseSegment,
    authEnabled: authProvider !== undefined,
    operationNames: Object.freeze([...operations.keys()]),
    operationDefinition(name: string): Operation | undefined {
      return definitions.get(name)
    },
    /** Whether the operation can answer FORBIDDEN, by permission or by policy. */
    operationCanForbid(name: string) {
      const operation = operations.get(name)
      return (
        typeof operation?.definition.auth === "object" ||
        operation?.policyCanDeny === true
      )
    },
    /** The feature that declares the operation, in a contract from combineContracts(). */
    operationFeature(name: string) {
      return featureOf(name)?.[0]
    },
    /** The REST base of the operation, when its feature or the contract sets one. */
    operationBaseSegment(name: string) {
      return featureOf(name)?.[1].baseSegment ?? contract.api?.baseSegment
    },
    /** The limit on requests to the operation, with the app's override applied. */
    operationRateLimit,
    operationErrors(name: string) {
      return operations.get(name)?.errors
    },
    operationMethod(name: string) {
      const operation = definitions.get(name)
      return operation && "method" in operation
        ? operation.method
        : ("GET" as const)
    },
    async invoke(
      name: string,
      input: unknown,
      caller?: z.input<typeof operationCallerSchema>,
      options?: z.input<typeof invocationOptionsSchema>
    ) {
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
        token: readSessionToken(credentials?.cookie, credentials?.secure),
      })
    },
  }
  registerRunner(runner, {
    module,
    services: createServiceContext.module,
    execute,
  })
  return runner
}

/** The module-lifetime service scope of a runner that assembleModules built. */
export function moduleServices(runner: object) {
  return internalsOf(runner).services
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
  rateLimiter: RateLimiter = createRateLimiter({ logger })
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
        rateLimiter
      )
    )
  )
  return runners
}
