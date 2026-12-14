import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { pathToFileURL } from "node:url"

import { openSqlite, sqliteDatabase } from "@def9/sqlite"
import { defineConfig, defineContract, defineModule, query } from "def9"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "def9/server"
import { z } from "zod"

const baseline = {
  async up(db) {
    await db.schema
      .createTable("feedback__items")
      .addColumn("title", "text", (column) => column.notNull())
      .execute()
    await db
      .insertInto("feedback__items")
      .values({ title: "Submitted" })
      .execute()
  },
}
const baselineProvider = {
  async getMigrations() {
    return { "0001_init": baseline }
  },
}

test("configured Kysely migrations run before the database provider returns the connection", async () => {
  const provider = sqliteDatabase({
    filename: ":memory:",
    migrations: baselineProvider,
  })
  const connection = await provider.open()
  try {
    const rows = await connection.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map(({ title }) => title),
      ["Submitted"]
    )
  } finally {
    await connection.close()
  }
})

test("model reads use the declared primary key for paging and single-row lookups", async () => {
  const module = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        title: query({
          auth: "public",
          input: z.object({ id: z.string() }),
          output: z.strictObject({ title: z.string() }).nullable(),
        }),
        titles: query({
          auth: "public",
          paginate: true,
          output: z.strictObject({ title: z.string() }).array(),
        }),
      },
    }),
  })
  const items = defineModel(module, {
    name: "items",
    schema: z.object({
      entry_key: z.string(),
      title: z.string(),
      votes: z.int(),
    }),
    primaryKey: { column: "entry_key" },
  })
  const service = defineService(module, {
    setup: ({ model }) => ({
      get(id) {
        return model(items).findById(id, { select: ["title"] })
      },
      list({ pagination }) {
        return model(items).findMany({
          select: ["title"],
          orderBy: [["votes", "desc"]],
          pagination,
        })
      },
    }),
  })
  const app = createApp(
    defineConfig({
      modules: [module],
      database: sqliteDatabase({
        filename: ":memory:",
        migrations: {
          async getMigrations() {
            return {
              "0001_init": {
                async up(db) {
                  await db.schema
                    .createTable("feedback__items")
                    .addColumn("entry_key", "text", (column) =>
                      column.primaryKey()
                    )
                    .addColumn("title", "text")
                    .addColumn("votes", "integer")
                    .execute()
                  await db
                    .insertInto("feedback__items")
                    .values([
                      { entry_key: "b", title: "Second", votes: 2 },
                      { entry_key: "a", title: "First", votes: 2 },
                      { entry_key: "c", title: "Third", votes: 1 },
                    ])
                    .execute()
                },
              },
            }
          },
        },
      }),
      setup: () => [
        defineHandlers(module, {
          title: ({ input, use }) => use(service).get(input.id),
          titles: ({ input, use }) => use(service).list(input),
        }),
      ],
    })
  )
  try {
    await app.start()
    const [runner] = app.modules
    assert.deepEqual(await runner.invoke("title", { id: "b" }), {
      kind: "success",
      data: { title: "Second" },
    })
    assert.deepEqual(await runner.invoke("title", { id: "missing" }), {
      kind: "success",
      data: null,
    })
    let cursor
    for (const [index, title] of ["First", "Second", "Third"].entries()) {
      const result = await runner.invoke("titles", { limit: 1, cursor })
      assert.equal(result.kind, "success")
      assert.deepEqual(result.data, [{ title }])
      const { hasMore, nextCursor } = result.meta.pagination
      assert.equal(hasMore, index < 2)
      if (hasMore) assert.equal(typeof nextCursor, "string")
      else assert.equal(nextCursor, null)
      cursor = nextCursor
    }
  } finally {
    await app.close()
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

  await writeFile(
    join(directory, "0002_seed.mjs"),
    `export default {
      async up(db) {
        await db.insertInto("feedback__items").values({ title: "Seeded" }).execute()
      },
    }`
  )
  await writeFile(
    join(directory, "0001_init.ts"),
    `export async function up(db: import(${JSON.stringify(import.meta.resolve("kysely"))}).Kysely<{ feedback__items: { title: string } }>) {
      await db.schema
        .createTable("feedback__items")
        .addColumn("title", "text", (column) => column.notNull())
        .execute()
    }`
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
    database: sqliteDatabase({
      filename,
      migrations: {
        async getMigrations() {
          return {
            "0001_init": {
              async up(db) {
                await db.schema
                  .createTable("configured_items")
                  .addColumn("title", "text")
                  .execute()
              },
            },
          }
        },
      },
    }),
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
        .selectFrom("kysely_migration")
        .select("name")
        .orderBy("name")
        .execute()
      assert.deepEqual(
        history.map((entry) => entry.name),
        ["0001_init", "0002_seed"]
      )
      const configured = await store.db
        .selectFrom("kysely_config_migration")
        .select("name")
        .execute()
      assert.deepEqual(
        configured.map(({ name }) => name),
        ["0001_init"]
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
    await first.migrate(baselineProvider)
    await first.db
      .updateTable("feedback__items")
      .set({ title: "Persisted" })
      .execute()
  } finally {
    await first.close()
  }

  const second = openSqlite(path)
  try {
    await second.migrate(baselineProvider)
    const rows = await second.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map((row) => row.title),
      ["Persisted"]
    )
    const history = await second.db
      .selectFrom("kysely_migration")
      .select("name")
      .execute()
    assert.deepEqual(
      history.map((row) => row.name),
      ["0001_init"]
    )
    await assert.rejects(
      second.migrate({
        async getMigrations() {
          return {}
        },
      }),
      /previously executed migration 0001_init is missing/
    )
  } finally {
    await second.close()
  }
})

test("rolls back schema and migration history when a pending migration fails", async () => {
  const store = openSqlite(":memory:")
  try {
    await assert.rejects(
      store.migrate({
        async getMigrations() {
          return {
            "0001_init": baseline,
            "0002_fail": {
              async up(db) {
                await db.insertInto("nonexistent").values({ id: 1 }).execute()
              },
            },
          }
        },
      }),
      (error) =>
        error.message === "Migration 0002_fail failed" &&
        /no such table/.test(error.cause?.message)
    )
    assert.deepEqual(
      await store.db.introspection.getTables({
        withInternalKyselyTables: true,
      }),
      []
    )
    await store.migrate(baselineProvider)
    const rows = await store.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map(({ title }) => title),
      ["Submitted"]
    )
  } finally {
    await store.close()
  }
})
