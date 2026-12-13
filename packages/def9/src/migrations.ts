import { readdir } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { z } from "zod"

import type { DatabaseConnection } from "./providers.js"

const migrationFilename = /^(\d{4}_[a-z][a-z0-9_]*)\.[cm]?[jt]s$/
const migrationExports = z
  .object({
    moduleId: z
      .string()
      .regex(/^[A-Za-z0-9_-]+$/)
      .default("app")
      .describe("Namespace for the migration history entry. Defaults to app."),
    default: z
      .unknown()
      .nonoptional()
      .describe(
        "Migration definition that is passed to the configured database adapter."
      ),
  })
  .describe("Exports read from a numbered app migration file.")

export async function migrateApp(
  appRoot: string,
  database: DatabaseConnection | undefined
) {
  const directory = resolve(appRoot, "migrations")
  const entries = await readdir(directory, { withFileTypes: true }).catch(
    (error: NodeJS.ErrnoException) => {
      if (error.code === "ENOENT") return []
      throw error
    }
  )
  const files = new Map<string, string>()
  for (const entry of entries) {
    if (!entry.isFile()) continue
    const id = migrationFilename.exec(entry.name)?.[1]
    if (!id) continue
    if (files.has(id)) {
      throw new Error(`Duplicate app migration ${id}`)
    }
    files.set(id, entry.name)
  }

  if (!files.size) return
  if (!database?.migrate) {
    throw new Error("App migrations require a migration-capable database")
  }

  for (const [id, filename] of [...files].sort(([first], [second]) =>
    first.localeCompare(second, "en")
  )) {
    try {
      const { moduleId, default: definition } = migrationExports.parse(
        await import(pathToFileURL(resolve(directory, filename)).href)
      )
      await database.migrate(moduleId, id, definition)
    } catch (error) {
      throw new Error(`Migration ${id} failed`, { cause: error })
    }
  }
}
