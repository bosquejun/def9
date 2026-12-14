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
import { createServiceResolver, type UseService } from "./services.ts"
import { handlersSchema, type Handler, type HandlerGroup } from "./handlers.ts"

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
  options: unknown = parseModuleOptions(module)
) {
  const { id, contract } = moduleSchema.parse(module)
  const logger = appLogger.child({ moduleId: id })
  const collectionName = contract.identity?.plural ?? pluralName(id)
  const createServiceContext = createServiceResolver(
    module,
    logger,
    getDatabase,
    options
  )
  const groupSchema = handlersSchema(contract.operations)
  const handlers = new Map<string, Handler<Operation>>()

  for (const group of groups) {
    if (group.module !== module) {
      throw new Error(`Expected handlers defined for module ${id}`)
    }
    for (const [name, handler] of Object.entries(
      groupSchema.parse(group.handlers)
    )) {
      if (handlers.has(name)) {
        throw new Error(`Duplicate handler for ${id}.${name}`)
      }
      handlers.set(name, handler)
    }
  }

  const operations = new Map<
    string,
    {
      definition: Operation
      handler: Handler<Operation>
      errors: ReadonlyMap<string, ErrorDefinition>
    }
  >()
  for (const [name, definition] of Object.entries(contract.operations)) {
    if (definition.auth !== "public" && !authProvider) {
      throw new Error(missingAuthProviderMessage(`${id}.${name}`))
    }
    const handler = handlers.get(name)
    if (!handler) {
      throw new Error(`Missing handler for ${id}.${name}`)
    }
    const errors = new Map<string, ErrorDefinition>()
    for (const code of definition.errors ?? []) {
      const error = getErrorDefinition(code, contract.errors)
      if (error) errors.set(code, error)
    }
    operations.set(name, { definition, handler, errors })
  }

  const runner = {
    id,
    logger,
    collectionName,
    singularName: contract.identity?.singular ?? id,
    apiBaseSegment: contract.api?.baseSegment,
    authEnabled: authProvider !== undefined,
    operationNames: Object.freeze([...operations.keys()]),
    operationDefinition(name: string): Operation | undefined {
      return Object.hasOwn(contract.operations, name)
        ? contract.operations[name]
        : undefined
    },
    operationErrors(name: string) {
      return operations.get(name)?.errors
    },
    operationMethod(name: string) {
      const operation = contract.operations[name]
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
      const operation = operations.get(name)
      if (!operation) {
        return { kind: "not_found" } as const
      }

      const { definition, handler } = operation
      const { requestId } = invocationOptionsSchema.parse(options ?? {})
      const operationLogger = logger.child({
        operation: name,
        ...(requestId === undefined ? {} : { requestId }),
      })
      const context = operationCallerSchema.parse(caller)
      const credentials =
        context && "credentials" in context ? context.credentials : undefined
      let user: AuthUser | null = null
      if (context && "user" in context) {
        user = context.user
      } else if (context && authProvider) {
        user = authUserSchema
          .nullable()
          .parse(await authProvider.resolve(context.credentials))
      }
      const parsed = await definition.input.safeParseAsync(input)
      if (!parsed.success) {
        return { kind: "invalid_input", issues: parsed.error.issues } as const
      }

      const access = definition.auth
      if (access !== "public" && !user) {
        return { kind: "unauthenticated" } as const
      }
      if (typeof access !== "string" && user) {
        const allowed = await authProvider?.hasPermission(
          user,
          `${id}:${access.permission}`
        )
        if (allowed !== true) return { kind: "forbidden" } as const
      }
      let effect: { session: SessionEffect } | undefined
      const session = Object.freeze({
        token: readSessionToken(credentials?.cookie, credentials?.secure),
        set(token: string, options: { expiresAt: string }) {
          effect = {
            session: sessionEffectSchema.parse({ token, ...options }),
          }
        },
        clear() {
          effect = { session: null }
        },
      })
      let result: unknown
      try {
        result = await handler({
          user,
          input: parsed.data,
          logger: operationLogger,
          session,
          use: createServiceContext(operationLogger),
          error: (code: string, details?: unknown) =>
            new AppError(code, code, details),
        })
      } catch (failure) {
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
          throw new Error(
            `Paginated operation ${id}.${name} must return page()`
          )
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
    },
  }
  moduleServiceScopes.set(runner, createServiceContext.module)
  return runner
}

/** A successful invocation, with any session cookie change the handler requested. */
type InvokeSuccess = {
  readonly kind: "success"
  readonly data: unknown
  readonly meta?: { readonly pagination: Page<unknown[]>["pagination"] }
  readonly session?: SessionEffect
}

const moduleServiceScopes = new WeakMap<object, UseService<Module, "module">>()

/** The module-lifetime service scope of a runner that assembleModules built. */
export function moduleServices(runner: object) {
  const use = moduleServiceScopes.get(runner)
  if (!use) throw new Error("Expected a module runner built by Def9")
  return use
}

export type ModuleRunner = ReturnType<typeof createModuleRunner>
export type ModuleSetup = AppSetup<DatabaseProvider | undefined>

export function assembleModules(
  configuredModules: readonly Module[],
  groups: readonly HandlerRegistration[],
  getDatabase: (module: Module) => DatabaseConnection | undefined,
  logger: Logger,
  auth?: AuthProvider,
  getOptions: (module: Module) => unknown = parseModuleOptions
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

  return Object.freeze(
    Array.from(registrations, ([module, moduleGroups]) =>
      buildModuleRunner(
        module,
        moduleGroups,
        logger,
        () => getDatabase(module),
        auth,
        getOptions(module)
      )
    )
  )
}
