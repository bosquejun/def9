import { z } from "zod"

import { createModelAccess, type ModelAccess } from "./model-access.js"
import type { DatabaseConnection } from "./providers.js"
import { moduleSchema, type Module } from "./schemas.js"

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

const serviceSchema = z.strictObject({
  lifetime: lifetimeSchema.default("context"),
  setup: z.custom<(context: never) => ServiceInstance>(
    (value) => typeof value === "function"
  ),
})

const serviceInstanceSchema = z.custom<ServiceInstance>(
  (value) =>
    typeof value === "object" &&
    value !== null &&
    typeof Reflect.get(value, "then") !== "function",
  "Service setup must synchronously return an object"
)

export function defineService<
  const Definition extends Module,
  Instance extends ServiceInstance,
>(
  module: Definition,
  options: {
    lifetime: "module"
    setup: (context: {
      use: UseService<NoInfer<Definition>, "module">
      model: ModelAccess<NoInfer<Definition>>
    }) => Instance
  }
): ServiceDefinition<Definition, "module", Instance>
export function defineService<
  const Definition extends Module,
  Instance extends ServiceInstance,
>(
  module: Definition,
  options: {
    lifetime?: "context"
    setup: (context: {
      use: UseService<NoInfer<Definition>>
      model: ModelAccess<NoInfer<Definition>>
    }) => Instance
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
  model: ModelAccess<Module>,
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
      const setup = service.setup as (context: {
        use: UseService<Module>
        model: ModelAccess<Module>
      }) => ReturnType<typeof service.setup>
      const instance = setup({ use, model })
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
  getDatabase?: () => DatabaseConnection | undefined
) {
  const model = createModelAccess(module, getDatabase)
  const useModule = createServiceScope(module, "module", model)
  return () => createServiceScope(module, "context", model, useModule)
}
