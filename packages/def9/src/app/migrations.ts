import { readdir } from "node:fs/promises"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import type { Migration, MigrationProvider } from "kysely/migration"
import { z } from "zod"

import type { Module } from "../contract/module.ts"
import { idempotencyMigrations } from "../idempotency/migrations.ts"
import { hasIdempotentOperations } from "../idempotency/rules.ts"
import { targetsFirst } from "./additions.ts"
import { unwrapModule, type AppConfig } from "./config.ts"
import type { Databases } from "./databases.ts"
import { databaseEnv } from "./env.ts"
import type { DatabaseConnection, MigrationLedger } from "./providers.ts"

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

/** Migrations from one source, with the database and ledger that record them. */
export type MigrationSet = {
  /** A module's ID, `app`, `jobs` for the job store's, `idempotency` for the requests callers can repeat, or `database` for ones passed to the database provider. */
  source: string
  database: DatabaseConnection
  provider: MigrationProvider
  ledger?: MigrationLedger
}

/** A migration and where it comes from. */
export type MigrationName = { source: string; name: string }

type Migrations = Record<string, Migration>

function migrationCapable(
  database: DatabaseConnection | undefined,
  message: string
) {
  if (!database?.migrate) throw new Error(message)
  return database
}

async function loadAppMigrations(appRoot: string) {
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

  const migrations: Migrations = {}
  for (const [id, filename] of files) {
    try {
      migrations[id] = migrationExports.parse(
        await import(pathToFileURL(resolve(directory, filename)).href)
      )
    } catch (error) {
      throw new Error(`Could not load migration ${id}`, { cause: error })
    }
  }
  return migrations
}

const migrationNameSchema = z.string().regex(/^\d{4}_[a-z][a-z0-9_]*$/)

async function loadModuleMigrations(module: Module): Promise<Migrations> {
  if (!module.migrations) return {}
  try {
    return z
      .object({ default: z.record(migrationNameSchema, migrationSchema) })
      .parse(await module.migrations()).default
  } catch (error) {
    throw new Error(`Could not load migrations for module ${module.id}`, {
      cause: error,
    })
  }
}

/**
 * Finds every migration in the order they apply: the database providers' own,
 * the job store's, the core's for idempotent operations, each module's, then
 * the app's, which may reference module tables. A module's come after those of
 * the modules it adds to. Each source has its own ledger, so their histories
 * never interleave.
 */
export async function findMigrations(
  appRoot: string,
  config: AppConfig,
  databases: Pick<Databases, "opened" | "shared" | "forModule">
) {
  const sets: MigrationSet[] = []
  for (const { provider, connection } of databases.opened) {
    if (!provider.migrations) continue
    sets.push({
      source: "database",
      database: migrationCapable(
        connection,
        "The database provider has migrations but can't apply them"
      ),
      provider: provider.migrations,
      ledger: ledgerTables("kysely_config_migration"),
    })
  }
  const jobs = config.jobs?.store?.migrations
  if (jobs) {
    sets.push({
      source: "jobs",
      database: migrationCapable(
        databases.shared,
        "The job store has migrations and requires a migration-capable database"
      ),
      provider: jobs,
      ledger: ledgerTables("def9_jobs_migrations"),
    })
  }
  sets.push(...idempotencySets(config, databases))
  for (const entry of targetsFirst(config.modules)) {
    if ("module" in entry && entry.migrations === "app") continue
    const module = unwrapModule(entry)
    const migrations = await loadModuleMigrations(module)
    if (!Object.keys(migrations).length) continue
    sets.push({
      source: module.id,
      database: migrationCapable(
        databases.forModule(module),
        `Module ${module.id} has migrations and requires a migration-capable database`
      ),
      provider: { getMigrations: async () => migrations },
      ledger: ledgerTables(
        `def9_module_${module.id.replaceAll("-", "_")}_migrations`
      ),
    })
  }
  const migrations = await loadAppMigrations(appRoot)
  if (Object.keys(migrations).length) {
    sets.push({
      source: "app",
      database: migrationCapable(
        databases.shared,
        "App migrations require a migration-capable database"
      ),
      provider: { getMigrations: async () => migrations },
    })
  }
  return sets
}

/** Each database that a module with idempotent operations uses keeps their answers. */
function idempotencySets(
  config: AppConfig,
  databases: Pick<Databases, "forModule">
): MigrationSet[] {
  const targets = new Set(
    config.modules
      .map(unwrapModule)
      .filter(hasIdempotentOperations)
      .map((module) =>
        migrationCapable(
          databases.forModule(module),
          `Module ${module.id} has idempotent operations, which keep their answers in a migration-capable database`
        )
      )
  )
  return Array.from(targets, (database) => ({
    source: "idempotency",
    database,
    provider: idempotencyMigrations,
    ledger: ledgerTables("def9_idempotency_migrations"),
  }))
}

function ledgerTables(name: string): MigrationLedger {
  return { migrationTableName: name, migrationLockTableName: `${name}_lock` }
}

export async function applyMigrations(sets: readonly MigrationSet[]) {
  for (const { database, provider, ledger } of sets) {
    await database.migrate?.(provider, ledger)
  }
}

export async function findPending(sets: readonly MigrationSet[]) {
  const pending: MigrationName[] = []
  for (const { source, database, provider, ledger } of sets) {
    if (!database.pendingMigrations) {
      throw new Error(
        "The database adapter can't list pending migrations. Implement pendingMigrations() in the adapter."
      )
    }
    const names = await database.pendingMigrations(provider, ledger)
    pending.push(...names.map((name) => ({ source, name })))
  }
  return pending
}

/**
 * Applies pending migrations, or refuses to start while there are any.
 * Returns which of the two it did.
 */
export async function migrateAtStartup(
  config: AppConfig,
  sets: readonly MigrationSet[]
) {
  const mode =
    config.migrations ??
    databaseEnv.values().DEF9_DATABASE_MIGRATIONS ??
    (process.env.NODE_ENV === "production" ? "check" : "apply")
  if (mode === "apply") {
    await applyMigrations(sets)
    return mode
  }
  const pending = await findPending(sets)
  if (!pending.length) return mode
  const names = pending.map(({ source, name }) => `${source}/${name}`)
  throw new Error(
    `The database has ${pending.length} pending ${pending.length === 1 ? "migration" : "migrations"}: ${names.join(", ")}. Run "def9 migrate" before starting the app, or set migrations: "apply" in the config to apply them at startup.`
  )
}
