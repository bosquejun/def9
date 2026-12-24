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
  isExtensionPoint,
  type CallExtension,
  type ContractExtensionPoints,
  type ExtensionPoint,
} from "../contract/extensions.ts"
import { callExtension, type ResolvedExtension } from "./extensions.ts"
import type { JobDefinition } from "../jobs/definition.ts"
import type { EnqueueOptions, JobQueue } from "../jobs/queue.ts"
import type { ContractEvents, EventDefinition } from "../contract/events.ts"
import { emitEvent, type EventBus } from "./events.ts"
import type { Tenant } from "../app/tenant.ts"

/** Emits the module's own events. */
export type ServiceEvents<Definition extends Module> = {
  /**
   * Announces that something happened, after checking the payload. Each
   * listener the app set up gets it in the background, once any transaction
   * around the call commits. Resolves with the event's ID.
   */
  emit<
    Event extends ContractEvents<Definition>[keyof ContractEvents<Definition>] &
      EventDefinition,
  >(
    event: Event,
    payload: z.input<Event["payload"]>
  ): Promise<{ id: string }>
}

/** Queues the module's own jobs. */
export type ServiceJobs<Definition extends Module> = {
  /**
   * Queues one of the module's registered jobs, after checking its input.
   * Inside `transaction()`, the job is stored once it commits.
   */
  enqueue<Input extends z.ZodType>(
    job: JobDefinition<Definition, Input>,
    input: z.input<Input>,
    options?: EnqueueOptions
  ): Promise<{ id: string }>
}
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

/** Calls one of the module's own extension points from a context service. */
export type UseExtension<Definition extends Module> = <
  Point extends
    ContractExtensionPoints<Definition>[keyof ContractExtensionPoints<Definition>] &
      ExtensionPoint,
>(
  point: Point
) => CallExtension<Point>

type ServiceContext<
  Definition extends Module,
  Lifetime extends ServiceLifetime = ServiceLifetime,
> = {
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
  /** Queues the module's background jobs. */
  jobs: ServiceJobs<Definition>
  /** Emits the module's events. */
  events: ServiceEvents<Definition>
} & ([Lifetime] extends ["module"]
  ? { use: UseService<Definition, Lifetime> }
  : {
      /**
       * The tenant the current operation runs in, such as an organization,
       * when it declares `tenant`. Models defined with `tenant: true` keep to
       * it on their own.
       */
      tenant: Tenant | undefined
      /**
       * Gets another service of the module, or a function that calls one of
       * the module's extension points. Call extension points that send,
       * charge or notify after the transaction that they follow.
       */
      use: UseService<Definition, Lifetime> & UseExtension<Definition>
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

type Extensions = ReadonlyMap<ExtensionPoint, ResolvedExtension>

function createServiceScope(
  module: Module,
  lifetime: ServiceLifetime,
  context: Omit<ServiceContext<Module, "module">, "use"> & {
    api?: UseApi
    tenant?: Tenant
  },
  extensions: Extensions,
  useModule?: UseService<Module>
): UseService<Module> {
  type Definition = ServiceDefinition<Module, ServiceLifetime, ServiceInstance>
  const instances = new Map<Definition, ServiceInstance>()
  const resolving = new Set<Definition>()

  function extensionCaller(point: ExtensionPoint) {
    const resolved = extensions.get(point)
    if (!resolved) {
      throw new Error(
        `Module ${module.id} can only call its own extension points`
      )
    }
    const { api } = context
    if (lifetime === "module" || !api) {
      throw new Error(
        `A module service cannot call extension point ${resolved.name}. Call it from a context service.`
      )
    }
    return (input: unknown) =>
      callExtension(point, resolved, input, { api, logger: context.logger })
  }

  /** What services receive: their own services and extension points. */
  function useInService(service: Definition | ExtensionPoint) {
    return isExtensionPoint(service) ? extensionCaller(service) : use(service)
  }

  /** What handlers and other callers receive: services only. */
  function use<Instance extends ServiceInstance>(
    service: ServiceDefinition<Module, ServiceLifetime, Instance>
  ): Instance {
    if (isExtensionPoint(service)) {
      throw new Error(
        `Only services call extension points. Call it from a service of ${module.id}.`
      )
    }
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
    if (cached) return cached as Instance
    if (resolving.has(service)) {
      throw new Error(`Circular service dependency in module ${module.id}`)
    }

    resolving.add(service)
    try {
      // This scope enforces the module and lifetime restrictions of the typed use().
      const setup = service.setup as (
        context: ServiceContext<Module>
      ) => Instance
      const instance = setup({
        ...context,
        use: useInService,
      } as unknown as ServiceContext<Module>)
      serviceInstanceSchema.parse(instance)
      instances.set(service, instance)
      return instance
    } finally {
      resolving.delete(service)
    }
  }
  return use
}

/** Gives each call its own services, and shares the module-lifetime ones. */
export type ServiceResolver = ReturnType<typeof createServiceResolver>

export function createServiceResolver(
  module: Module,
  logger: Logger,
  rateLimit: ServiceRateLimit,
  getDatabase?: () => DatabaseConnection | undefined,
  options?: unknown,
  extensions: Extensions = new Map(),
  getJobs: () => JobQueue | undefined = () => undefined,
  getEvents: () => EventBus | undefined = () => undefined
) {
  const errors = module.contract.errors ?? {}
  const jobs: ServiceJobs<Module> = {
    enqueue(job, input, enqueueOptions) {
      if (job.module !== module) {
        throw new Error(`Module ${module.id} can only queue its own jobs`)
      }
      const queue = getJobs()
      if (!queue) {
        throw new Error(
          `Module ${module.id} queued a job outside an app. Jobs need createApp().`
        )
      }
      return queue.enqueue(job, input, enqueueOptions)
    },
  }
  const events: ServiceEvents<Module> = {
    emit: (event, payload) => emitEvent(module, event, payload, getEvents()),
  }
  const context = {
    jobs,
    events,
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
  const useModule = createServiceScope(module, "module", context, extensions)
  return Object.assign(
    (logger: Logger, api: UseApi, tenant?: Tenant) =>
      createServiceScope(
        module,
        "context",
        {
          ...context,
          logger,
          api,
          tenant:
            tenant &&
            Object.freeze({
              id: tenant.id,
              ...(tenant.implicit && { implicit: tenant.implicit }),
            }),
          model: createModelAccess(module, getDatabase, tenant?.id),
        },
        extensions,
        useModule
      ),
    { module: useModule }
  )
}
