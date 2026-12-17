import { z } from "zod"

import { createModelAccess, type ModelAccess } from "../data/model-access.ts"
import {
  PublicAppError,
  type AppError,
  type ErrorDetails,
} from "../contract/errors.ts"
import {
  createRunTransaction,
  type RunTransaction,
} from "../data/transaction.ts"
import type { DatabaseConnection } from "../app/providers.ts"
import type { Logger } from "../app/logger.ts"
import type { ServiceRateLimit } from "../rate-limit/limiter.ts"
import type { UseApi } from "./api.ts"
import {
  moduleSchema,
  type Module,
  type ModuleOptions,
} from "../contract/module.ts"

const lifetimeSchema = z.enum(["context", "module"])
type ServiceLifetime = z.infer<typeof lifetimeSchema>

type ServiceInstance = object & { then?: never }

type ServiceDefinition<
  Definition extends Module,
  Lifetime extends ServiceLifetime,
  Instance extends ServiceInstance,
> = Readonly<{
  module: Definition
  lifetime: Lifetime
  setup: (context: never) => Instance
}>

export type UseService<
  Definition extends Module,
  Lifetime extends ServiceLifetime = ServiceLifetime,
> = <Instance extends ServiceInstance>(
  service: ServiceDefinition<Definition, Lifetime, Instance>
) => Instance

type ServiceError<Definition extends Module> = <
  Code extends Extract<
    keyof NonNullable<Definition["contract"]["errors"]>,
    string
  >,
>(
  code: Code,
  message: string,
  ...details: ErrorDetails<Definition["contract"]["errors"], Code>
) => AppError

type ServiceContext<
  Definition extends Module,
  Lifetime extends ServiceLifetime = ServiceLifetime,
> = {
  use: UseService<Definition, Lifetime>
  /** Structured logger scoped to the service's module or current operation. */
  logger: Logger
  model: ModelAccess<Definition>
  /**
   * Runs the module's model calls inside the callback as one change: all of
   * them are stored, or none if it throws. Calls in other services of the
   * module join in. Other queries may wait, so keep slow work outside.
   * It is rolled back after five seconds unless `timeoutMs` says otherwise.
   */
  transaction: RunTransaction
  /** The options the app installed the module with, parsed by the module's options schema. */
  options: ModuleOptions<Definition>
  /** Creates a declared application error with a message safe to return to callers. */
  appError: ServiceError<Definition>
  /** Limits how often something can be attempted, such as guessing a password. */
  rateLimit: ServiceRateLimit
} & ([Lifetime] extends ["module"]
  ? unknown
  : {
      /** Calls another installed module's operations as the current operation's actor. */
      api: UseApi
    })

const serviceSchema = z
  .strictObject({
    lifetime: lifetimeSchema
      .default("context")
      .describe(
        "Instance lifetime. Context services are created per operation and module services are shared by the module runner."
      ),
    setup: z
      .custom<(context: never) => ServiceInstance>(
        (value) => typeof value === "function"
      )
      .describe(
        "Synchronous factory for the service instance. Receives access to model queries and service dependencies."
      ),
  })
  .describe(
    "Service definition for business logic and model access within a module."
  )

const serviceInstanceSchema = z
  .custom<ServiceInstance>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      typeof Reflect.get(value, "then") !== "function",
    "Service setup must synchronously return an object"
  )
  .describe(
    "Object returned by a service factory. Its methods can perform asynchronous work."
  )

/** Defines a shared service instance created on first use by the module runner. */
export function defineService<
  const Definition extends Module,
  Instance extends ServiceInstance,
>(
  module: Definition,
  options: {
    lifetime: "module"
    setup: (context: ServiceContext<NoInfer<Definition>, "module">) => Instance
  }
): ServiceDefinition<Definition, "module", Instance>
/** Defines a service instance created on first use within an operation invocation. */
export function defineService<
  const Definition extends Module,
  Instance extends ServiceInstance,
>(
  module: Definition,
  options: {
    lifetime?: "context"
    setup: (context: ServiceContext<NoInfer<Definition>>) => Instance
  }
): ServiceDefinition<Definition, "context", Instance>
export function defineService(
  module: Module,
  options: z.input<typeof serviceSchema>
) {
  moduleSchema.parse(module)
  return Object.freeze({ ...serviceSchema.parse(options), module })
}

function createServiceScope(
  module: Module,
  lifetime: ServiceLifetime,
  context: Omit<ServiceContext<Module, "module">, "use"> & { api?: UseApi },
  useModule?: UseService<Module>
): UseService<Module> {
  type Definition = ServiceDefinition<Module, ServiceLifetime, ServiceInstance>
  const instances = new Map<Definition, ServiceInstance>()
  const resolving = new Set<Definition>()

  return function use(service) {
    if (service.module !== module) {
      throw new Error(`Module ${module.id} can only use its own services`)
    }
    if (service.lifetime === "context" && lifetime === "module") {
      throw new Error("A module service cannot use a context service")
    }
    if (service.lifetime === "module" && useModule) {
      return useModule(service)
    }

    const cached = instances.get(service)
    if (cached) return cached as ReturnType<typeof service.setup>
    if (resolving.has(service)) {
      throw new Error(`Circular service dependency in module ${module.id}`)
    }

    resolving.add(service)
    try {
      // This scope enforces the module and lifetime restrictions of the typed use().
      const setup = service.setup as (
        context: ServiceContext<Module>
      ) => ReturnType<typeof service.setup>
      const instance = setup({ ...context, use } as ServiceContext<Module>)
      serviceInstanceSchema.parse(instance)
      instances.set(service, instance)
      return instance
    } finally {
      resolving.delete(service)
    }
  }
}

export function createServiceResolver(
  module: Module,
  logger: Logger,
  rateLimit: ServiceRateLimit,
  getDatabase?: () => DatabaseConnection | undefined,
  options?: unknown
) {
  const errors = module.contract.errors ?? {}
  const context = {
    logger,
    rateLimit,
    model: createModelAccess(module, getDatabase),
    transaction: createRunTransaction(module, getDatabase),
    options: options as ModuleOptions<Module>,
    appError(code: string, message: string, details?: unknown) {
      if (!Object.hasOwn(errors, code)) {
        throw new Error(`Unknown application error ${module.id}.${code}`)
      }
      return new PublicAppError(code, message, details)
    },
  }
  const useModule = createServiceScope(module, "module", context)
  return Object.assign(
    (logger: Logger, api: UseApi) =>
      createServiceScope(
        module,
        "context",
        { ...context, logger, api },
        useModule
      ),
    { module: useModule }
  )
}
