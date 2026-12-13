import type { z } from "zod"

import {
  appConfigSchema,
  contractSchema,
  moduleSchema,
  mutationSchema,
  querySchema,
  type AppConfig,
  type Contract,
  type Module,
  type Mutation,
  type Operation,
  type Query,
} from "./schemas.js"

export type { AppConfig, Contract, Module, Mutation, Operation, Query }
export type {
  DatabaseConnection,
  DatabaseProvider,
  FrameworkProvider,
} from "./providers.js"
export { createId, id } from "./id.js"
export type { ModelReadOptions } from "./model-access.js"

interface OperationOptions extends Pick<
  Query,
  "auth" | "input" | "output" | "label" | "description"
> {
  auth: Query["auth"]
  input: Query["input"]
  output: Query["output"]
  label?: Query["label"]
  description?: Query["description"]
}

interface QueryOptions
  extends OperationOptions, Omit<Query, keyof OperationOptions> {
  collection?: Query["collection"]
  singleton?: Query["singleton"]
}

type MutationInput = z.input<typeof mutationSchema>

interface MutationOptions
  extends OperationOptions, Omit<MutationInput, keyof OperationOptions> {
  method?: MutationInput["method"]
}

interface ContractOptions extends Contract {
  operations: Contract["operations"]
}

/**
 * Declares a read operation with Zod input and output schemas. The REST adapter serves queries over GET.
 * @param definition Access requirement, schemas, and optional collection or singleton routing.
 */
export function query<const Definition extends Query>(
  definition: Definition & QueryOptions
) {
  return querySchema.parse(definition) as Definition
}

/**
 * Declares a write operation with Zod input and output schemas. The REST adapter reads a JSON body.
 * @param definition Access requirement, schemas, and optional HTTP method.
 */
export function mutation<const Definition extends MutationInput>(
  definition: Definition & MutationOptions
) {
  type Method = "method" extends keyof Definition
    ? | Exclude<Definition["method"], undefined>
      | (undefined extends Definition["method"] ? "POST" : never)
    : "POST"
  return mutationSchema.parse(definition) as Omit<Definition, "method"> & {
    method: Method
  }
}

/**
 * Validates the module's named operations and preserves their names and schemas for type inference.
 * @param definition The module's public operation definitions, before handlers are attached.
 */
export function defineContract<const Definition extends Contract>(
  definition: Definition & ContractOptions
) {
  return contractSchema.parse(definition) as Definition
}

/** Declares a module ID, its contract, and optional naming overrides for routes and models. */
export function defineModule<const Definition extends Module>(
  definition: Definition
) {
  return moduleSchema.parse(definition) as Definition
}

/** Validates the installed modules and the providers used when the application starts. */
export function defineConfig<
  const Modules extends AppConfig["modules"],
  const Database extends DatabaseProvider | undefined = undefined,
>(
  definition: Omit<AppConfig, "modules" | "database" | "setup"> & {
    modules: Modules
    database?: Database
    setup?: AppSetup<NoInfer<Database>>
  }
) {
  appConfigSchema.parse(definition)
  // Handler groups are attached to module instances by reference.
  return definition
}
import type { AppSetup, DatabaseProvider } from "./providers.js"
