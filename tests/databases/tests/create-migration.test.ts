import assert from "node:assert/strict"
import {
  mkdir,
  mkdtemp,
  readdir,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"

import { defineConfig, defineContract, defineModule } from "@def9/core"
import {
  applyPendingMigrations,
  createMigration,
  defineModel,
  pendingMigrations,
} from "@def9/core/server"
import { openTestDatabase, testDatabase } from "@def9/test-support"
import { z } from "zod"

/** An empty app folder where generated migrations can import def9. */
async function setUp(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9-generate-"))
  const cwd = process.cwd()
  t.after(async () => {
    process.chdir(cwd)
    await rm(root, { recursive: true, force: true })
  })
  process.chdir(root)
  await writeFile("package.json", '{"type":"module"}')
  await mkdir("node_modules/@def9", { recursive: true })
  const def9 = fileURLToPath(import.meta.resolve("@def9/core"))
  await symlink(dirname(dirname(def9)), "node_modules/@def9/core", "dir")
  /** A config whose ideas module has these fields. */
  function config(shape: Record<string, z.ZodType>) {
    const ideas = defineModule({
      id: "idea",
      contract: defineContract({ operations: {} }),
    })
    defineModel(ideas, { schema: z.object(shape) })
    return defineConfig({
      database: testDatabase({ directory: root }),
      modules: [ideas],
    })
  }
  return { config, root }
}

const title = z.string()

test("generated migrations follow the models and keep the data", async (t) => {
  const { config, root } = await setUp(t)
  const first = config({ title, votes: z.number().int() })
  assert.deepEqual(await createMigration(first, { name: "init" }), {
    path: "migrations/0001_init.ts",
    notes: [],
  })
  assert.equal(
    await readFile("migrations/0001_init.ts", "utf8"),
    `import { addEntityColumns, type Migration } from "@def9/core/migrations"

export default {
  async up(db) {
    await db.schema
      .createTable("ideas")
      .$call(addEntityColumns)
      .addColumn("title", "text", (column) => column.notNull())
      .addColumn("votes", "integer", (column) => column.notNull())
      .execute()
  },
} satisfies Migration
`
  )
  // Generating never touches the app's own database.
  assert.equal((await readdir(".")).includes("app.sqlite"), false)
  await applyPendingMigrations(first)
  const store = await openTestDatabase<{ ideas: Record<string, unknown> }>(root)
  await store.insert("ideas", {
    id: "a",
    createdAt: "now",
    updatedAt: "now",
    title: "Kept",
    votes: 3,
  })

  assert.deepEqual(await createMigration(first, { name: "nothing" }), {
    path: undefined,
    notes: [],
  })

  const second = config({
    headline: title,
    votes: z.number().int(),
    status: z.enum(["open", "closed"]).default("open"),
    score: z.number().nullable(),
  })
  const result = await createMigration(second, {
    name: "add-status",
    renames: ["ideas.title=headline"],
  })
  assert.equal(result.path, "migrations/0002_add_status.ts")
  assert.match(
    await readFile("migrations/0002_add_status.ts", "utf8"),
    /^import type \{ Migration \} from "@def9\/core\/migrations"\n/
  )
  assert.deepEqual(await pendingMigrations(second), [
    { source: "app", name: "0002_add_status" },
  ])
  await applyPendingMigrations(second)
  const [row] = await store.db.selectFrom("ideas").selectAll().execute()
  assert.equal(row.headline, "Kept")
  assert.equal(row.status, "open")
  assert.equal(row.score, null)

  const third = config({ headline: title, votes: z.number().int() })
  const kept = await createMigration(third, { name: "cleanup" })
  assert.equal(kept.path, undefined)
  assert.equal(kept.notes.length, 2)
  assert.match(kept.notes[0], /ideas\.status isn't in the model, so it stays/)
  const dropped = await createMigration(third, {
    name: "cleanup",
    drops: ["ideas.status", "ideas.score"],
  })
  assert.deepEqual(dropped.notes, [])
  await applyPendingMigrations(third)
  assert.deepEqual(
    (await store.describeTables())
      .find(({ name }) => name === "ideas")
      ?.columns.map(({ name }) => name),
    ["id", "createdAt", "updatedAt", "headline", "votes"]
  )
  await store.close()
})

test("changes that could lose or invent data stop without writing a file", async (t) => {
  const { config } = await setUp(t)
  const name = "change"
  await assert.rejects(
    createMigration(config({ title, done: z.bigint() }), { name }),
    /ideas\.done has a type Def9 can't create a column for/
  )
  await createMigration(config({ title }), { name: "init" })

  const renamed = config({ headline: title })
  await assert.rejects(
    createMigration(renamed, { name }),
    /ideas\.headline is required.*--rename ideas\.title=headline/
  )
  let calls = 0
  await assert.rejects(
    createMigration(
      config({ title, token: z.string().default(() => `${calls++}`) }),
      { name }
    ),
    /ideas\.token is required/
  )
  await assert.rejects(
    createMigration(config({ title }), { name, drops: ["ideas.title"] }),
    /still uses title/
  )
  await assert.rejects(
    createMigration(renamed, { name, renames: ["ideas.nope=headline"] }),
    /There is no column ideas\.nope/
  )
  await assert.rejects(createMigration(renamed, { name: "../escape" }))

  const changed = await createMigration(
    config({ title: z.number().int().nullable() }),
    { name }
  )
  assert.equal(changed.path, undefined)
  assert.equal(changed.notes.length, 2)
  assert.match(changed.notes[0], /integer in the model and text/)
  assert.match(changed.notes[1], /nullable in the model and required/)
  assert.deepEqual(await readdir("migrations"), ["0001_init.ts"])
})

test("a hand-written migration counts, and modules with their own migrations are left alone", async (t) => {
  const { config } = await setUp(t)
  await mkdir("migrations")
  await writeFile(
    "migrations/0004_manual.ts",
    `export const up = (db) => db.schema.createTable("ideas")
      .addColumn("id", "text", (column) => column.primaryKey())
      .addColumn("createdAt", "text", (column) => column.notNull())
      .addColumn("updatedAt", "text", (column) => column.notNull())
      .addColumn("title", "varchar(200)", (column) => column.notNull())
      .execute()`
  )
  const packaged = defineModule({
    id: "packaged",
    contract: defineContract({ operations: {} }),
    migrations: async () => ({ default: {} }),
  })
  defineModel(packaged, { schema: z.object({ title }) })
  const { database, modules } = config({ title })
  const unchanged = defineConfig({ database, modules: [...modules, packaged] })
  assert.deepEqual(await createMigration(unchanged, { name: "next" }), {
    path: undefined,
    notes: [],
  })
  const { path } = await createMigration(
    config({ title, note: title.nullable() }),
    { name: "next" }
  )
  assert.equal(path, "migrations/0005_next.ts")
})

test("boolean, date and JSON fields get columns, and existing rows their defaults", async (t) => {
  const { config, root } = await setUp(t)
  await createMigration(config({ title }), { name: "init" })
  await applyPendingMigrations(config({ title }))
  const store = await openTestDatabase<{ ideas: Record<string, unknown> }>(root)
  t.after(() => store.close())
  const row = { id: "a", createdAt: "now", updatedAt: "now", title: "Kept" }
  await store.insert("ideas", row)

  const wider = config({
    title,
    done: z.boolean().default(true),
    due: z.date().default(new Date("2026-01-02T03:04:05.000Z")),
    seen: z.date().nullable(),
    tags: z.array(z.string()).default(["it's", 'a "tag"']),
  })
  const { path, notes } = await createMigration(wider, { name: "more" })
  assert.deepEqual(notes, [])
  assert.match(
    await readFile(String(path), "utf8"),
    /"done", "integer", \(column\) => column\.notNull\(\)\.defaultTo\(1\)/
  )
  await applyPendingMigrations(wider)
  const [stored] = await store.db.selectFrom("ideas").selectAll().execute()
  assert.deepEqual(
    { ...stored },
    {
      ...row,
      done: 1,
      due: "2026-01-02T03:04:05.000Z",
      seen: null,
      tags: JSON.stringify(["it's", 'a "tag"']),
    }
  )
  assert.deepEqual(await createMigration(wider, { name: "nothing" }), {
    path: undefined,
    notes: [],
  })

  for (const [field, message] of [
    [z.date().default(() => new Date()), /ideas\.extra is required/],
    [z.object({ at: z.date() }), /ideas\.extra has a type Def9 can't create/],
    [z.union([z.string(), z.date()]), /ideas\.extra has a type/],
  ] as const) {
    const changed = config({ ...{ title }, extra: field })
    await assert.rejects(createMigration(changed, { name: "no" }), message)
  }
})
