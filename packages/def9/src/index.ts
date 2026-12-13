import {
  appConfigSchema,
  contractSchema,
  moduleSchema,
  querySchema,
  type AppConfig,
  type Contract,
  type Module,
  type Query,
} from "./schemas.js"

export type { AppConfig, Contract, Module, Query }
export type {
  DatabaseConnection,
  DatabaseProvider,
  FrameworkProvider,
} from "./providers.js"
export { createId, id } from "./id.js"
export type { ModelReadOptions } from "./model-access.js"

export function query<const Definition extends Query>(definition: Definition) {
  return querySchema.parse(definition) as Definition
}

export function defineContract<const Definition extends Contract>(
  definition: Definition
) {
  return contractSchema.parse(definition) as Definition
}

export function defineModule<const Definition extends Module>(
  definition: Definition
) {
  return moduleSchema.parse(definition) as Definition
}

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
