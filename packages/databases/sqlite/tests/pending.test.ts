import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  query,
} from "@def9/core"
import type { Migration } from "@def9/core/migrations"
import {
  applyPendingMigrations,
  createApp,
  databaseDrift,
  defineHandlers,
  pendingMigrations,
} from "@def9/core/server"
import { openSqlite, sqliteDatabase } from "@def9/sqlite"
import { sql } from "kysely"
import { z } from "zod"

const createTable = (name: string): Migration => ({
  up: (db) => db.schema.createTable(name).addColumn("id", "text").execute(),
})
const notes = defineModule({
  id: "notes",
  contract: defineContract({
    operations: {
      ping: query({
        auth: "public",
        input: z.object({}),
        output: z.object({ ok: z.boolean() }),
      }),
    },
  }),
  migrations: async () => ({
    default: {
      "0001_init": createTable("notes"),
      "0002_tags": createTable("notes__tags"),
    },
  }),
})
const handlers = defineHandlers(notes, { ping: () => ({ ok: true }) })
const all = [
  { source: "database", name: "0001_base" },
  { source: "notes", name: "0001_init" },
  { source: "notes", name: "0002_tags" },
  { source: "app", name: "0001_app" },
]

/** Works in an empty app folder with one migration from each source. */
async function setUp(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9-pending-"))
  const cwd = process.cwd()
  const variables = ["NODE_ENV", "DEF9_DATABASE_MIGRATIONS"] as const
  const saved = variables.map((name) => [name, process.env[name]] as const)
  t.after(async () => {
    process.chdir(cwd)
    for (const [name, value] of saved) {
      if (value === undefined) delete process.env[name]
      else process.env[name] = value
    }
    await rm(root, { recursive: true, force: true })
  })
  for (const name of variables) delete process.env[name]
  process.chdir(root)
  await mkdir("migrations")
  await writeFile(
    "migrations/0001_app.mjs",
    `export const up = (db) => db.schema.createTable("extras").addColumn("id", "text").execute()`
  )
  const filename = join(root, "app.sqlite")
  const warnings: string[] = []
  const config = (migrations?: "apply" | "check") =>
    defineConfig({
      database: sqliteDatabase({
        filename,
        migrations: {
          getMigrations: async () => ({ "0001_base": createTable("base") }),
        },
      }),
      migrations,
      logger: defineLogger({
        write: ({ level, message }) => {
          if (level === "warn") warnings.push(message)
        },
      }),
      modules: [notes],
    })
  async function start(migrations?: "apply" | "check") {
    const app = createApp(config(migrations), handlers)
    try {
      await app.start()
    } finally {
      await app.close()
    }
  }
  return { config, filename, start, warnings }
}

test("production refuses to start with pending migrations until they are applied", async (t) => {
  const { config, filename, start } = await setUp(t)
  process.env.NODE_ENV = "production"
  await assert.rejects(
    start(),
    /4 pending migrations: database\/0001_base, notes\/0001_init, notes\/0002_tags, app\/0001_app\. Run "def9 migrate"/
  )
  const store = openSqlite(filename)
  assert.deepEqual(
    await store.db.introspection.getTables({ withInternalKyselyTables: true }),
    []
  )
  await store.close()

  assert.deepEqual(await pendingMigrations(config()), all)
  assert.deepEqual(await applyPendingMigrations(config()), all)
  assert.deepEqual(await applyPendingMigrations(config()), [])
  assert.deepEqual(await pendingMigrations(config()), [])
  await start()
})

test("the config wins over the variable, which wins over NODE_ENV", async (t) => {
  const { start } = await setUp(t)
  process.env.DEF9_DATABASE_MIGRATIONS = "check"
  await assert.rejects(start(), /4 pending migrations/)
  process.env.NODE_ENV = "production"
  process.env.DEF9_DATABASE_MIGRATIONS = "apply"
  await assert.rejects(start("check"), /4 pending migrations/)
  await start()
  await start("check")
})

test("startup applies pending migrations outside production", async (t) => {
  const { config, start } = await setUp(t)
  await start()
  assert.deepEqual(await pendingMigrations(config()), [])
})

test("drift lists what changed outside the migrations, and production only warns", async (t) => {
  const { config, filename, start, warnings } = await setUp(t)
  // Nothing has run yet, and pending migrations aren't drift.
  assert.deepEqual(await databaseDrift(config()), [])
  await writeFile(
    "migrations/0002_index.mjs",
    `export const up = (db) => db.schema.createIndex("extras_id").on("extras").column("id").unique().execute()`
  )
  await applyPendingMigrations(config())
  assert.deepEqual(await databaseDrift(config()), [])
  process.env.NODE_ENV = "production"
  await start()
  assert.equal(warnings.length, 0)

  const store = openSqlite(filename)
  const change = (statement: string) => sql.raw(statement).execute(store.db)
  await change("drop table notes__tags")
  await change("drop index extras_id")
  await change("alter table notes add column extra text")
  await change("create index notes_extra on notes (extra)")
  await change("drop table base")
  await change("create table base (id integer not null)")
  await change("create table someone_elses (id text)")
  await store.close()

  const expected = [
    "base.id is integer, but the migrations make it text",
    "base.id is required, but the migrations make it nullable",
    "extras is missing its unique index on id",
    "No migration adds the column notes.extra",
    "No migration adds the index on extra of notes",
    "The table notes__tags is missing",
  ]
  assert.deepEqual(await databaseDrift(config()), expected)
  await start()
  assert.equal(warnings.length, 1)
  for (const difference of expected) {
    assert.ok(warnings[0].includes(difference), difference)
  }
  // Applying at startup skips the check, so development stays quick.
  await start("apply")
  assert.equal(warnings.length, 1)
})
