import type { Module } from "../contract/module.ts"
import { unwrapModule, type AppConfig } from "./config.ts"
import {
  databaseConnectionSchema,
  type DatabaseConnection,
  type DatabaseProvider,
} from "./providers.ts"

/** Opens the shared database and any a module brings, and knows which one each module uses. */
export function createDatabases(config: AppConfig) {
  let shared: DatabaseConnection | undefined
  const byModule = new Map<Module, DatabaseConnection>()
  const opened: {
    provider: DatabaseProvider
    connection: DatabaseConnection
  }[] = []

  async function open(provider: DatabaseProvider) {
    const connection = await provider.open()
    databaseConnectionSchema.parse(connection)
    opened.push({ provider, connection })
    return connection
  }

  return {
    /** Every open connection with the provider that opened it, in opening order. */
    opened: opened as readonly (typeof opened)[number][],
    get shared() {
      return shared
    },
    forModule: (module: Module) => byModule.get(module) ?? shared,
    async open() {
      if (config.database) shared = await open(config.database)
      for (const entry of config.modules) {
        if (!("module" in entry) || !entry.database) continue
        byModule.set(unwrapModule(entry), await open(entry.database))
      }
    },
  }
}

export type Databases = ReturnType<typeof createDatabases>
