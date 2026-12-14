import { readdir } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import type { Migration } from "kysely/migration"
import { z } from "zod"

import type { DatabaseConnection } from "./providers.js"

const migrationFilename = /^(\d{4}_[a-z][a-z0-9_]*)\.[cm]?[jt]s$/
const migrationSchema = z.object({
  up: z.custom<Migration["up"]>((value) => typeof value === "function"),
  down: z
    .custom<NonNullable<Migration["down"]>>(
      (value) => typeof value === "function"
    )
    .optional(),
})
const migrationExports = z.union([
  z
    .object({ default: migrationSchema })
    .transform(({ default: migration }) => migration),
  migrationSchema,
])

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

  const migrations: Record<string, Migration> = {}
  for (const [id, filename] of files) {
    try {
      migrations[id] = migrationExports.parse(
        await import(pathToFileURL(resolve(directory, filename)).href)
      )
    } catch (error) {
      throw new Error(`Could not load migration ${id}`, { cause: error })
    }
  }
  await database.migrate({
    async getMigrations() {
      return migrations
    },
  })
}
