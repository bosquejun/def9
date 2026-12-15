import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import { openSqlite, sqliteDatabase } from "@def9/sqlite"
import { defineConfig, defineContract, defineModule, query } from "def9"
import type { Migration } from "def9/migrations"
import {
  applyPendingMigrations,
  createApp,
  defineHandlers,
  pendingMigrations,
} from "def9/server"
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
  const config = (migrations?: "apply" | "check") =>
    defineConfig({
      database: sqliteDatabase({
        filename,
        migrations: {
          getMigrations: async () => ({ "0001_base": createTable("base") }),
        },
      }),
      migrations,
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
  return { config, filename, start }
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
