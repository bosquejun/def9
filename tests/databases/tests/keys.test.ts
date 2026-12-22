import assert from "node:assert/strict"
import {
  mkdir,
  mkdtemp,
  readFile,
  rm,
  symlink,
  writeFile,
} from "node:fs/promises"
import { tmpdir } from "node:os"
import { dirname, join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  id,
  mutation,
  successOutput,
} from "@def9/core"
import {
  applyPendingMigrations,
  createApp,
  createMigration,
  databaseDrift,
  defineHandlers,
  defineModel,
  defineService,
  fk,
  ForeignKeyConflictError,
  UniqueConflictError,
} from "@def9/core/server"
import { openTestDatabase, testDatabase } from "@def9/test-support"
import { z } from "zod"

/** An empty app folder where generated migrations can import def9. */
async function setUp(t: TestContext) {
  const root = await mkdtemp(join(tmpdir(), "def9-keys-"))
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
  return {
    root,
    config: (module: ReturnType<typeof blogModule>) =>
      defineConfig({
        database: testDatabase({ directory: root }),
        modules: [module],
      }),
  }
}

const Post = defineEntity({
  schema: { slug: z.string(), title: z.string() },
  idPrefix: "pst",
})
const blogModule = () =>
  defineModule({
    id: "blog",
    contract: defineContract({
      entity: Post,
      operations: {
        check: mutation({
          auth: "public",
          input: z.object({}),
          output: successOutput,
        }),
      },
    }),
  })
const commentSchema = z.object({
  id: id("cmt"),
  postId: id("pst"),
  parentId: id("cmt").nullable(),
  position: z.int(),
})
const comments = {
  name: "comments",
  primaryKey: { column: "id", prefix: "cmt" },
  schema: commentSchema,
} as const

test("models declare keys and indexes, and the database enforces them", async (t) => {
  const { config } = await setUp(t)
  const blog = blogModule()
  const posts = defineModel(blog, { unique: ["slug"], indexes: ["title"] })
  const commentsModel = defineModel(blog, {
    ...comments,
    foreignKeys: {
      postId: fk(posts),
      parentId: fk("self", { onDelete: "cascade" }),
    },
    unique: [["postId", "position"]],
  })
  const made = await createMigration(config(blog), { name: "init" })
  assert.deepEqual(made.notes, [])
  assert.equal(
    await readFile(String(made.path), "utf8"),
    `import { addEntityColumns, type Migration } from "@def9/core/migrations"

export default {
  async up(db) {
    await db.schema
      .createTable("blogs")
      .$call(addEntityColumns)
      .addColumn("slug", "text", (column) => column.notNull())
      .addColumn("title", "text", (column) => column.notNull())
      .execute()
    await db.schema
      .createIndex("blogs_slug_unique")
      .on("blogs")
      .columns(["slug"])
      .unique()
      .execute()
    await db.schema
      .createIndex("blogs_title_index")
      .on("blogs")
      .columns(["title"])
      .execute()
    await db.schema
      .createTable("blog__comments")
      .addColumn("id", "text", (column) => column.primaryKey().notNull())
      .addColumn("postId", "text", (column) => column.notNull().references("blogs.id").onDelete("restrict"))
      .addColumn("parentId", "text", (column) => column.references("blog__comments.id").onDelete("cascade"))
      .addColumn("position", "integer", (column) => column.notNull())
      .execute()
    await db.schema
      .createIndex("blog__comments_postId_position_unique")
      .on("blog__comments")
      .columns(["postId","position"])
      .unique()
      .execute()
    await db.schema
      .createIndex("blog__comments_parentId_index")
      .on("blog__comments")
      .columns(["parentId"])
      .execute()
  },
} satisfies Migration
`
  )
  assert.equal(
    (await createMigration(config(blog), { name: "nothing" })).path,
    undefined
  )

  const service = defineService(blog, {
    setup: ({ model }) => ({
      posts: model(posts),
      comments: model(commentsModel),
    }),
  })
  let failure: unknown
  const app = createApp(
    config(blog),
    defineHandlers(blog, {
      async check({ use }) {
        const { posts, comments } = use(service)
        const run = async () => {
          const post = await posts.create({ slug: "a", title: "A" })
          await assert.rejects(
            posts.create({ slug: "a", title: "B" }),
            UniqueConflictError
          )
          const row = { postId: post.id, parentId: null, position: 1 }
          const first = await comments.create(row)
          await assert.rejects(comments.create(row), UniqueConflictError)
          const missing = { ...row, postId: posts_id(), position: 2 }
          await assert.rejects(
            comments.create(missing),
            (error) =>
              error instanceof ForeignKeyConflictError &&
              error.table === "blog__comments"
          )
          const reply = await comments.create({
            ...row,
            parentId: first.id,
            position: 2,
          })
          await assert.rejects(posts.delete(post.id), ForeignKeyConflictError)
          await comments.delete(first.id)
          assert.equal(
            await comments.findById(reply.id, { select: ["id"] }),
            null
          )
          assert.equal(await posts.delete(post.id), true)
        }
        await run().catch((error) => (failure = error))
        return { success: true as const }
      },
    })
  )
  const posts_id = () => posts.createId() as z.output<typeof Post>["id"]
  t.after(() => app.close())
  await app.start()
  await app.api(blog).asSystem("test").check({})
  if (failure) throw failure
})

test("later migrations add, keep and drop indexes with the data in place", async (t) => {
  const { config, root } = await setUp(t)
  const first = blogModule()
  defineModel(first)
  defineModel(first, {
    ...comments,
    schema: commentSchema.omit({ parentId: true }),
  })
  await createMigration(config(first), { name: "init" })
  await applyPendingMigrations(config(first))

  const second = blogModule()
  const posts = defineModel(second, {
    columns: { editorId: z.string().nullable() },
    unique: ["slug"],
    indexes: ["editorId"],
  })
  defineModel(second, {
    ...comments,
    foreignKeys: {
      postId: fk(posts),
      parentId: fk("self", { onDelete: "setNull" }),
    },
  })
  const added = await createMigration(config(second), { name: "keys" })
  assert.equal(added.notes.length, 2)
  assert.match(
    added.notes.join("\n"),
    /fails if rows of blogs already repeat a value of slug/
  )
  assert.match(
    added.notes.join("\n"),
    /blog__comments\.postId is a foreign key to blogs\.id \(restrict\) in the model and not a foreign key in the migrations/
  )
  await applyPendingMigrations(config(second))
  const store = await openTestDatabase(root)
  t.after(() => store.close())
  const table = async (name: string) =>
    (await store.describeTables()).find((found) => found.name === name)
  const described = await table("blog__comments")
  assert.deepEqual(
    described?.columns.find(({ name }) => name === "parentId")?.foreignKey,
    { table: "blog__comments", column: "id", onDelete: "setNull" }
  )
  assert.deepEqual(
    described?.indexes?.map(({ columns }) => columns),
    [["parentId"], ["postId"]]
  )
  assert.deepEqual(await databaseDrift(config(second)), [])

  // Renaming keeps an index, and dropping a column takes its index along.
  const third = blogModule()
  const ThirdPost = { columns: { writerId: z.string().nullable() } }
  defineModel(third, { ...ThirdPost, unique: ["slug"], indexes: ["writerId"] })
  defineModel(third, {
    ...comments,
    schema: commentSchema.omit({ parentId: true }),
  })
  const changed = await createMigration(config(third), {
    name: "rename",
    renames: ["blogs.editorId=writerId"],
    drops: ["blog__comments.parentId"],
  })
  assert.deepEqual(changed.notes, [
    "blog__comments has an index on postId that the model doesn't declare, so it stays. Declare it, or drop it in a migration you write yourself.",
  ])
  await applyPendingMigrations(config(third))
  assert.deepEqual(
    (await table("blogs"))?.indexes?.map(({ columns, unique }) => [
      ...columns,
      unique,
    ]),
    [
      ["writerId", false],
      ["slug", true],
    ]
  )
  assert.deepEqual(
    (await table("blog__comments"))?.columns.map(({ name }) => name),
    ["id", "postId", "position"]
  )
})

test("hand-written keys count, and impossible changes stop", async (t) => {
  const { config } = await setUp(t)
  await mkdir("migrations")
  await writeFile(
    "migrations/0001_manual.mjs",
    `import { sql } from "kysely"
export async function up(db) {
  for (const statement of [
    "create table blogs (id text primary key, slug text not null unique, title text not null, \\"createdAt\\" text not null, \\"updatedAt\\" text not null)",
    "create table blog__comments (id text primary key, \\"postId\\" text not null references blogs, \\"parentId\\" text, position integer not null)",
    "create index by_post on blog__comments (\\"postId\\", position)",
    "create index recent on blogs (title) where title <> ''",
  ]) await db.executeQuery({ sql: statement, parameters: [], query: { kind: "RawNode" } })
}`.replace('import { sql } from "kysely"\n', "")
  )
  const blog = blogModule()
  const posts = defineModel(blog, { unique: ["slug"] })
  defineModel(blog, { ...comments, foreignKeys: { postId: fk(posts) } })
  assert.deepEqual(await createMigration(config(blog), { name: "next" }), {
    path: undefined,
    notes: [],
  })

  const required = blogModule()
  const target = defineModel(required, { unique: ["slug"] })
  defineModel(required, {
    ...comments,
    schema: commentSchema.extend({ originId: id("pst") }),
    foreignKeys: { postId: fk(target), originId: fk(target) },
  })
  await assert.rejects(
    createMigration(config(required), { name: "next" }),
    /originId is a required foreign key/
  )
  const without = defineModule({
    id: "blog",
    contract: defineContract({ operations: {} }),
  })
  defineModel(without, { schema: z.object({ title: z.string() }) })
  await assert.rejects(
    createMigration(
      defineConfig({ database: testDatabase(), modules: [without] }),
      {
        name: "next",
        drops: ["blogs.slug"],
      }
    ),
    /blogs\.slug is part of a unique constraint/
  )
})

test("long index names are shortened to what Postgres allows, and stay different", async (t) => {
  const { config, root } = await setUp(t)
  const blog = blogModule()
  const long = "aColumnWithAVeryLongNameThatFillsUpTheIndexName"
  defineModel(blog, {
    name: "records",
    primaryKey: { column: "id", prefix: "rec" },
    schema: z.object({
      id: id("rec"),
      [`${long}One`]: z.string(),
      [`${long}Two`]: z.string(),
    }),
    indexes: [`${long}One`, `${long}Two`],
  })
  await createMigration(config(blog), { name: "init" })
  await applyPendingMigrations(config(blog))
  const store = await openTestDatabase(root)
  t.after(() => store.close())
  const table = (await store.describeTables()).find(
    ({ name }) => name === "blog__records"
  )
  const names = (table?.indexes ?? []).map(({ name }) => name ?? "")
  assert.equal(new Set(names).size, 2)
  for (const name of names)
    assert.match(name, /^blog__records_aColumn\w+_[0-9a-f]{8}$/)
  assert.ok(names.every((name) => Buffer.byteLength(name) <= 60))
  assert.deepEqual(await databaseDrift(config(blog)), [])
})
