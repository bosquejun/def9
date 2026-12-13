import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { openSqlite, sqlite, sqliteDatabase } from "@def9/sqlite"
import { defineConfig } from "def9"
import { createApp } from "def9/server"

function initialMigration(db) {
  return {
    id: "0001_init",
    statements: [
      db.schema
        .createTable("feedback__items")
        .addColumn("title", "text", (column) => column.notNull())
        .compile(),
      db.insertInto("feedback__items").values({ title: "Submitted" }).compile(),
    ],
  }
}

test("configured migrations run before the database provider returns the connection", async () => {
  const provider = sqliteDatabase({
    filename: ":memory:",
    migrations: {
      feedback: [
        {
          id: "0001_init",
          statements: [
            {
              sql: "CREATE TABLE feedback__items (title TEXT NOT NULL)",
              parameters: [],
            },
          ],
        },
      ],
    },
  })
  const connection = await provider.open()
  try {
    assert.deepEqual(
      await connection.db.selectFrom("feedback__items").selectAll().execute(),
      []
    )
  } finally {
    await connection.close()
  }
})

test("startup applies root migrations before discovered handlers read typed models", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 migrations "))
  const workingDirectory = process.cwd()
  t.after(async () => {
    process.chdir(workingDirectory)
    await rm(root, { recursive: true, force: true })
  })
  process.chdir(root)
  const directory = join(root, "migrations")
  await mkdir(directory)

  async function writeMigration(filename, sql, parameters = [], moduleId) {
    const definition = { statements: [{ sql, parameters }] }
    const namespace = moduleId
      ? `export const moduleId = ${JSON.stringify(moduleId)}\n`
      : ""
    await writeFile(
      join(directory, filename),
      `${namespace}export default ${JSON.stringify(definition)}\n`
    )
  }

  await writeMigration(
    "0002_seed.mjs",
    "INSERT INTO feedback__items VALUES (?)",
    ["Seeded"]
  )
  await writeMigration(
    "0001_init.mjs",
    "CREATE TABLE feedback__items (title TEXT NOT NULL)",
    [],
    "feedback"
  )
  await writeFile(join(directory, "snapshot.json"), "{}")
  await writeFile(join(root, "package.json"), '{"type":"module"}')
  const moduleDirectory = join(root, "dist", "modules", "feedback")
  await mkdir(join(moduleDirectory, "server"), { recursive: true })
  const moduleEntry = join(moduleDirectory, "index.js")
  const zod = JSON.stringify(import.meta.resolve("zod"))
  await writeFile(
    moduleEntry,
    `
    import { defineContract, defineModule, query } from ${JSON.stringify(import.meta.resolve("def9"))}
    import { z } from ${zod}
    export default defineModule({
      id: "feedback",
      contract: defineContract({
        operations: {
          titles: query({ auth: "public", input: z.object({}), output: z.array(z.string()) }),
        },
      }),
    })
  `
  )
  await writeFile(
    join(moduleDirectory, "server", "handlers.js"),
    `
    import { defineHandlers, defineModel, defineService } from ${JSON.stringify(import.meta.resolve("def9/server"))}
    import { z } from ${zod}
    import module from "../index.js"
    const items = defineModel(module, {
      name: "items",
      schema: z.object({ title: z.string() }),
      primaryKey: { column: "title" },
    })
    const service = defineService(module, {
      setup: ({ model }) => ({
        async list() {
          const rows = await model(items).findMany({
            select: ["title"], orderBy: [["title", "asc"]], limit: 1
          })
          return rows.map((row) => row.title)
        },
      }),
    })
    export default defineHandlers(module, { titles: ({ use }) => use(service).list() })
  `
  )
  const { default: module } = await import(pathToFileURL(moduleEntry).href)
  const filename = join(root, "def9.sqlite")
  const config = defineConfig({
    database: sqlite({ filename }),
    modules: [module],
  })

  for (const title of ["Seeded", "Edited"]) {
    const app = createApp(config)
    try {
      await app.start()
      assert.deepEqual(await app.modules[0].invoke("titles", {}), {
        kind: "success",
        data: [title],
      })
    } finally {
      await app.close()
    }
    const store = openSqlite(filename)
    try {
      const history = await store.db
        .selectFrom("def9_migrations")
        .select("module")
        .orderBy("id")
        .execute()
      assert.deepEqual(
        history.map((entry) => entry.module),
        ["feedback", "app"]
      )
      await store.db
        .updateTable("feedback__items")
        .set({ title: "Edited" })
        .execute()
    } finally {
      await store.close()
    }
  }

  const missingDatabase = createApp(defineConfig({ modules: [] }))
  await assert.rejects(
    missingDatabase.start(),
    /App migrations require a migration-capable database/
  )
  await missingDatabase.close()
})

test("preserves rows across a restart and records each successful migration once", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "def9-sqlite-test-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = join(directory, "def9.sqlite")
  const first = openSqlite(path)
  try {
    assert.equal(
      first.applyMigration("feedback", initialMigration(first.db)),
      true
    )
    await first.db
      .updateTable("feedback__items")
      .set({ title: "Persisted" })
      .execute()
  } finally {
    await first.close()
  }

  const second = openSqlite(path)
  try {
    assert.equal(
      second.applyMigration("feedback", initialMigration(second.db)),
      false
    )
    const rows = await second.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map((row) => row.title),
      ["Persisted"]
    )
    const history = await second.db
      .selectFrom("def9_migrations")
      .select("id")
      .execute()
    assert.deepEqual(
      history.map((row) => row.id),
      ["0001_init"]
    )
    assert.throws(
      () =>
        second.applyMigration("feedback", {
          id: "0001_init",
          statements: [{ sql: "SELECT 1", parameters: [] }],
        }),
      /Migration checksum changed/
    )
  } finally {
    await second.close()
  }
})

test("rolls back schema and bookkeeping when a statement fails", async () => {
  const store = openSqlite(":memory:")
  try {
    const migration = initialMigration(store.db)
    assert.throws(
      () =>
        store.applyMigration("feedback", {
          ...migration,
          statements: [
            ...migration.statements,
            { sql: "INSERT INTO nonexistent VALUES (1)", parameters: [] },
          ],
        }),
      /no such table/
    )
    assert.equal(store.applyMigration("feedback", migration), true)
    const rows = await store.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.equal(rows.length, 1)
    assert.equal(rows[0].title, "Submitted")
  } finally {
    await store.close()
  }
})
