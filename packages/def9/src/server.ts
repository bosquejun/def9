import { statSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { z, ZodObject } from "zod"

import { createId, id, idPrefixSchema } from "./id.js"
import { migrateApp } from "./migrations.js"
import { pluralName, type PluralName } from "./naming.js"
import {
  databaseConnectionSchema,
  frameworkRuntimeSchema,
  type AppSetup,
  type DatabaseConnection,
  type DatabaseProvider,
  type FrameworkRuntime,
  type HandlerRegistration,
} from "./providers.js"
import {
  appConfigSchema,
  moduleSchema,
  serverModuleSchema,
  unwrapModule,
  type AppConfig,
  type Module,
  type Query,
  type ServerModule,
} from "./schemas.js"
import { createServiceResolver, type UseService } from "./services.js"

export { defineService } from "./services.js"

type Handler<
  Operation extends Query,
  Definition extends Module = Module,
> = (context: {
  input: z.output<Operation["input"]>
  use: UseService<Definition>
}) => z.input<Operation["output"]> | Promise<z.input<Operation["output"]>>

type Handlers<Definition extends Module> = {
  [Name in keyof Definition["contract"]["operations"]]?: Handler<
    Definition["contract"]["operations"][Name],
    Definition
  >
}

const modelSchema = z
  .strictObject({
    name: z.string().regex(/^(?:[a-z][A-Za-z0-9]*|[a-z0-9]+(?:-[a-z0-9]+)*)$/),
    schema: z.instanceof(ZodObject),
    primaryKey: z.strictObject({
      column: z.string().regex(/^[a-z0-9][a-z0-9_]*$/),
      prefix: idPrefixSchema.optional(),
    }),
  })
  .superRefine(({ schema, primaryKey }, context) => {
    if (!Object.hasOwn(schema.shape, primaryKey.column)) {
      context.addIssue({
        code: "custom",
        path: ["primaryKey", "column"],
        message: `Model schema is missing primary key column ${primaryKey.column}`,
      })
    }
  })

const derivedModelSchema = z.strictObject({
  schema: z.instanceof(ZodObject),
  idPrefix: idPrefixSchema.optional(),
})
type ModelOptions = z.infer<typeof modelSchema>
type SnakeCase<Name extends string> =
  Name extends `${infer First}-${infer Rest}`
    ? `${First}_${SnakeCase<Rest>}`
    : Name
type ModuleName<
  Definition extends Module,
  Kind extends "singular" | "plural",
  Default,
> = Definition extends { identity: Record<Kind, infer Name extends string> }
  ? Name
  : "identity" extends keyof Definition
    ? Extract<NonNullable<Definition["identity"]>[Kind], string> | Default
    : Default
type ModelName<Definition extends Module> = ModuleName<
  Definition,
  "plural",
  PluralName<Definition["id"]>
>
type ModelKey<Definition extends Module> =
  `${SnakeCase<ModuleName<Definition, "singular", Lowercase<Definition["id"]>>>}_id`

export function defineModel<
  const Definition extends Module,
  Shape extends ZodObject["shape"],
  Config extends ZodObject["_zod"]["config"],
>(
  module: Definition,
  model: Omit<z.input<typeof derivedModelSchema>, "schema"> & {
    schema: ZodObject<Shape, Config>
  }
): {
  module: Definition
  name: ModelName<Definition>
  table: SnakeCase<ModelName<Definition>>
  primaryKey: {
    column: ModelKey<Definition>
    prefix: string | undefined
  }
  schema: ZodObject<
    Shape & Record<ModelKey<Definition>, ReturnType<typeof id>>,
    Config
  >
  createId(): string
}
export function defineModel<
  const Definition extends Module,
  const Model extends ModelOptions,
>(
  module: Definition,
  model: Model
): Model & {
  module: Definition
  table: `${Definition["id"]}__${SnakeCase<Model["name"]>}`
  createId(): string
}
export function defineModel(module: Module, model: unknown) {
  const { id: moduleId, identity } = moduleSchema.parse(module)
  const derived = derivedModelSchema.safeParse(model)
  let parsed: ModelOptions
  if (derived.success) {
    const column = `${(identity?.singular ?? moduleId.toLowerCase()).replaceAll("-", "_")}_id`
    const { schema } = derived.data
    const prefix = derived.data.idPrefix ?? identity?.idPrefix
    if (Object.hasOwn(schema.shape, column)) {
      throw new Error(
        `Model for ${module.id} already declares generated column ${column}`
      )
    }
    parsed = modelSchema.parse({
      name: identity?.plural ?? pluralName(moduleId),
      primaryKey: { column, prefix },
      schema: schema.safeExtend({ [column]: id(prefix) }),
    })
  } else {
    parsed = modelSchema.parse(model)
  }
  const keySchema = parsed.schema.shape[parsed.primaryKey.column]
  return {
    ...parsed,
    module,
    table: `${derived.success ? "" : `${moduleId}__`}${parsed.name.replaceAll("-", "_")}`,
    createId() {
      const value = createId(parsed.primaryKey.prefix)
      keySchema.parse(value)
      return value
    },
  }
}

const handlerSchema = z.custom<Handler<Query>>(
  (value) => typeof value === "function",
  "Expected a handler function"
)

function handlersSchema(operations: Module["contract"]["operations"]) {
  const operationName = z
    .string()
    .refine(
      (name) => Object.hasOwn(operations, name),
      "Expected a declared operation name"
    )
  return z.record(operationName, handlerSchema)
}

export function defineHandlers<const Definition extends Module>(
  module: Definition,
  handlers: Handlers<NoInfer<Definition>>
) {
  const { contract } = moduleSchema.parse(module)
  const parsed = handlersSchema(contract.operations).parse(handlers)

  // The record schema checks operation names and callability. Each operation's
  // input and output schemas establish its specific handler signature.
  return { module, handlers: parsed as Handlers<Definition> }
}

export function defineServerModule<
  const Definition extends Module,
  const Database extends DatabaseProvider | undefined = undefined,
>(
  module: Definition,
  options: {
    database?: Database
    setup: AppSetup<
      NoInfer<Database> extends DatabaseProvider
        ? Database
        : DatabaseProvider | undefined
    >
  }
) {
  const registration = { ...options, module }
  serverModuleSchema.parse(registration)
  return registration
}

type HandlerGroup<Definition extends Module> = ReturnType<
  typeof defineHandlers<Definition>
>

export function createModuleRunner<const Definition extends Module>(
  module: Definition,
  ...groups: HandlerGroup<NoInfer<Definition>>[]
) {
  return buildModuleRunner(module, groups)
}

function buildModuleRunner(
  module: Module,
  groups: readonly HandlerRegistration[],
  getDatabase?: () => DatabaseConnection | undefined
) {
  const { id, contract, identity } = moduleSchema.parse(module)
  const collectionName = identity?.plural ?? pluralName(id)
  const createServiceContext = createServiceResolver(module, getDatabase)
  const groupSchema = handlersSchema(contract.operations)
  const handlers = new Map<string, Handler<Query>>()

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
    { input: Query["input"]; output: Query["output"]; handler: Handler<Query> }
  >()
  for (const [name, { input, output }] of Object.entries(contract.operations)) {
    const handler = handlers.get(name)
    if (!handler) {
      throw new Error(`Missing handler for ${id}.${name}`)
    }
    operations.set(name, { input, output, handler })
  }

  return {
    id,
    collectionName,
    singularName: identity?.singular ?? id,
    operationNames: Object.freeze([...operations.keys()]),
    operationCollection(name: string) {
      return contract.operations[name]?.collection ? collectionName : undefined
    },
    operationSingleton(name: string) {
      return contract.operations[name]?.singleton === true
    },
    async invoke(name: string, input: unknown) {
      const operation = operations.get(name)
      if (!operation) {
        return { kind: "not_found" } as const
      }

      const parsed = await operation.input.safeParseAsync(input)
      if (!parsed.success) {
        return { kind: "invalid_input", issues: parsed.error.issues } as const
      }

      const result = await operation.handler({
        input: parsed.data,
        use: createServiceContext(),
      })
      return {
        kind: "success",
        data: await operation.output.parseAsync(result),
      } as const
    },
  }
}

export type ModuleRunner = ReturnType<typeof createModuleRunner>
export type ModuleSetup = AppSetup<DatabaseProvider | undefined>

type ConfiguredHandlerGroup<Entry> = Entry extends {
  module: infer Definition extends Module
}
  ? HandlerGroup<Definition>
  : Entry extends Module
    ? HandlerGroup<Entry>
    : never

async function loadModuleHandlers(module: Module, path: string) {
  const registrationSchema = z.object({
    module: z.custom<Module>(
      (value) => value === module,
      `Expected handlers for module ${module.id}`
    ),
    handlers: z.unknown().nonoptional(),
  })
  try {
    const { default: registration } = await import(pathToFileURL(path).href)
    return registrationSchema.parse(registration)
  } catch (error) {
    throw new Error(`Failed to load handlers for ${module.id}`, {
      cause: error,
    })
  }
}

type AppHandlerGroup<Config extends AppConfig> = ConfiguredHandlerGroup<
  Config["modules"][number]
>

export function createApp<const Config extends AppConfig>(
  config: Config,
  ...groups: AppHandlerGroup<NoInfer<Config>>[]
) {
  appConfigSchema.parse(config)
  const appRoot = process.cwd()
  const { database: databaseProvider, framework: frameworkProvider } = config
  const configuredModules = config.modules.map(unwrapModule)
  const serverModules = config.modules.filter(
    (entry): entry is ServerModule => "module" in entry
  )
  const explicit = new Set(
    [...groups, ...serverModules].map(({ module }) => module)
  )
  const handlerFiles = new Map<Module, string>()
  for (const module of configuredModules) {
    if (explicit.has(module)) continue
    const path = resolve(
      appRoot,
      "dist",
      "modules",
      module.id,
      "server",
      "handlers.js"
    )
    if (statSync(path, { throwIfNoEntry: false })?.isFile()) {
      handlerFiles.set(module, path)
    }
  }
  // The config builder types setup from this database provider's open result.
  const setup = config.setup as
    AppSetup<DatabaseProvider | undefined> | undefined
  let database: DatabaseConnection | undefined
  const moduleDatabases = new Map<Module, DatabaseConnection>()
  const getDatabase = (module: Module) =>
    moduleDatabases.get(module) ?? database
  let modules =
    setup || serverModules.length || handlerFiles.size
      ? undefined
      : assembleModules(configuredModules, groups, getDatabase)
  const databases: DatabaseConnection[] = []
  let framework: FrameworkRuntime | undefined
  let startup: Promise<string | undefined> | undefined
  let shutdown: Promise<void> | undefined

  async function closeProviders() {
    const errors: unknown[] = []
    const providers = framework ? [framework, ...databases] : databases
    for (const provider of providers) {
      try {
        await provider.close()
      } catch (error) {
        errors.push(error)
      }
    }
    if (errors.length) throw new AggregateError(errors, "App shutdown failed")
  }

  async function openDatabase(provider?: DatabaseProvider) {
    if (!provider) return undefined
    const connection = await provider.open()
    databaseConnectionSchema.parse(connection)
    databases.unshift(connection)
    return connection
  }

  async function prepareModules() {
    database = await openDatabase(databaseProvider)
    await migrateApp(appRoot, database)
    if (modules) return modules

    const registrations: HandlerRegistration[] = [
      ...groups,
      ...((await setup?.({ database })) ?? []),
    ]
    for (const { module, database: provider, setup } of serverModules) {
      const connection = provider ? await openDatabase(provider) : database
      if (connection && provider) moduleDatabases.set(module, connection)
      const setupModule = setup as ModuleSetup
      for (const handlers of await setupModule({ database: connection })) {
        if (handlers.module !== module) {
          throw new Error(
            `Server setup for ${module.id} returned handlers for another module`
          )
        }
        registrations.push(handlers)
      }
    }
    for (const [module, path] of handlerFiles) {
      if (registrations.some((entry) => entry.module === module)) continue
      registrations.push(await loadModuleHandlers(module, path))
    }
    return assembleModules(configuredModules, registrations, getDatabase)
  }

  async function startProviders() {
    try {
      const runners = await prepareModules()

      let address: string | undefined
      if (frameworkProvider) {
        framework = frameworkProvider.create()
        frameworkRuntimeSchema.parse(framework)
        await framework.mount(runners)
        address = await framework.start()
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

  return {
    get modules() {
      if (!modules) {
        throw new Error("Start the app before accessing its configured modules")
      }
      return modules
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

function assembleModules(
  configuredModules: readonly Module[],
  groups: readonly HandlerRegistration[],
  getDatabase: (module: Module) => DatabaseConnection | undefined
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
      buildModuleRunner(module, moduleGroups, () => getDatabase(module))
    )
  )
}
