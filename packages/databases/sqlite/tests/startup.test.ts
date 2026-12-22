import assert from "node:assert/strict"
import { mkdir, mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

type FixtureDatabase = {
  feedback__items: { title: string }
  kysely_migration: { name: string }
  kysely_config_migration: { name: string }
}
import { pathToFileURL } from "node:url"

import { defineConfig } from "@def9/core"
import { createApp } from "@def9/core/server"
import { openSqlite, sqliteDatabase } from "@def9/sqlite"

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
    import { defineContract, defineModule, query } from ${JSON.stringify(import.meta.resolve("@def9/core"))}
    import { z } from ${zod}
    export default defineModule({
      id: "feedback",
      contract: defineContract({
        operations: {
          titles: query({ auth: "public", input: z.object({}), output: z.array(z.object({ title: z.string() })) }),
        },
      }),
    })
  `
  )
  await writeFile(
    join(moduleDirectory, "server", "handlers.js"),
    `
    import { defineHandlers, defineModel, defineService } from ${JSON.stringify(import.meta.resolve("@def9/core/server"))}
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
          return rows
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
        data: [{ title }],
      })
    } finally {
      await app.close()
    }
    const store = openSqlite<FixtureDatabase>(filename)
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
