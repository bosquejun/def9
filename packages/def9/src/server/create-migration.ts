import { mkdir, rm, writeFile } from "node:fs/promises"
import { resolve } from "node:path"

import { z } from "zod"

import { appConfigSchema, unwrapModule, type AppConfig } from "../app/config.ts"
import type { Databases } from "../app/databases.ts"
import { applyMigrations, findMigrations } from "../app/migrations.ts"
import { databaseConnectionSchema } from "../app/providers.ts"
import { planChanges } from "../schema/plan.ts"
import { renderMigration } from "../schema/render.ts"
import { modelTables, tableSchema } from "../schema/tables.ts"
import { findHandlerSources, loadModuleHandlers } from "./discovery.ts"
import { registeredModels } from "./model.ts"

const identifier = "[A-Za-z0-9_]+"
const createMigrationSchema = z.strictObject({
  name: z
    .string()
    .transform((name) => name.replaceAll("-", "_"))
    .pipe(
      z
        .string()
        .regex(
          /^[a-z][a-z0-9_]*$/,
          "Name the migration with lowercase words, such as add_status"
        )
    ),
  renames: z
    .array(
      z
        .string()
        .regex(
          new RegExp(`^${identifier}\\.${identifier}=${identifier}$`),
          "Expected a rename such as feedbacks.title=headline"
        )
        .transform((value) => {
          const [table, from, to] = value.split(/[.=]/)
          return { table, from, to }
        })
    )
    .default([]),
  drops: z
    .array(
      z
        .string()
        .regex(
          new RegExp(`^${identifier}\\.${identifier}$`),
          "Expected a column such as feedbacks.title"
        )
        .transform((value) => {
          const [table, column] = value.split(".")
          return { table, column }
        })
    )
    .default([]),
})

/** The models of every module whose tables the app's migrations create. */
async function appModels(appRoot: string, config: AppConfig) {
  const modules = config.modules
    .filter(
      (entry) =>
        ("module" in entry && entry.migrations === "app") ||
        !unwrapModule(entry).migrations
    )
    .map(unwrapModule)
  // Models register themselves when the handlers that use them load.
  for (const [module, load] of findHandlerSources(appRoot, modules)) {
    await loadModuleHandlers(module, load)
  }
  return modules.flatMap(registeredModels)
}

/**
 * Writes a migration with the changes the app's models need, and returns its
 * path. Def9 replays the existing migrations in a temporary database and
 * compares the result with the models, so it never reads or changes the app's
 * own database. Call it from the app's root.
 */
export async function createMigration(
  config: AppConfig,
  options: z.input<typeof createMigrationSchema>
) {
  appConfigSchema.parse(config)
  const { name, ...edits } = createMigrationSchema.parse(options)
  const provider = config.database
  if (!provider?.openTemporary) {
    throw new Error(
      "Generating migrations needs a database whose adapter has openTemporary()"
    )
  }
  const appRoot = process.cwd()
  // App migrations run on the shared database, so a module with its own isn't part of them.
  const shared: AppConfig = {
    ...config,
    modules: config.modules.filter(
      (entry) => !("module" in entry && entry.database)
    ),
  }
  const models = await appModels(appRoot, shared)
  const connection = databaseConnectionSchema.parse(
    await provider.openTemporary()
  )
  const wanted = modelTables(models, connection.codecs)
  const databases: Pick<Databases, "opened" | "shared" | "forModule"> = {
    opened: [{ provider, connection }],
    shared: connection,
    forModule: () => connection,
  }

  async function replay() {
    if (!connection.describeTables) {
      throw new Error("The database adapter can't describe its tables")
    }
    const sets = await findMigrations(appRoot, shared, databases)
    await applyMigrations(sets)
    const app = sets.find(({ source }) => source === "app")
    return {
      tables: z.array(tableSchema).parse(await connection.describeTables()),
      names: Object.keys((await app?.provider.getMigrations()) ?? {}),
    }
  }

  try {
    const { tables, names } = await replay()
    const { changes, notes } = planChanges(tables, wanted, edits)
    if (!changes.length) return { path: undefined, notes }

    const last = Math.max(0, ...names.map((id) => Number(id.slice(0, 4))))
    const number = String(last + 1).padStart(4, "0")
    const path = `migrations/${number}_${name}.ts`
    await mkdir(resolve(appRoot, "migrations"), { recursive: true })
    await writeFile(resolve(appRoot, path), renderMigration(changes), {
      flag: "wx",
    })
    try {
      // Run the file itself, so a migration that can't work is never left behind.
      const after = await replay()
      if (planChanges(after.tables, wanted).changes.length) {
        throw new Error("The migration didn't make every change")
      }
    } catch (error) {
      await rm(resolve(appRoot, path))
      throw new Error("Could not generate a working migration", {
        cause: error,
      })
    }
    return { path, notes }
  } finally {
    await connection.close()
  }
}
