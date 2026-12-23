import assert from "node:assert/strict"
import { test } from "node:test"

import { defineLogger } from "@def9/core"
import type { Migration } from "@def9/core/migrations"
import { createLogger } from "@def9/core/server"
import { postgres, postgresJobs } from "@def9/postgres"
import { sql } from "kysely"

import { newSchema, onServer, openAt, operations } from "./support/database.ts"

const provider = (migrations: Record<string, Migration>) => ({
  getMigrations: async () => migrations,
})
const createTable = (name: string): Migration => ({
  up: (db) =>
    db.schema
      .createTable(name)
      .addColumn("id", "text", (column) => column.primaryKey())
      .addColumn("amount", "integer")
      .addColumn("ratio", "real")
      .addColumn("label", "text")
      .execute(),
})

test("columns hold and sort what SQLite's do", onServer, async (t) => {
  const { db, insert, findMany, migrate } = await openAt(t, await newSchema(t))
  await migrate(provider({ "0001_init": createTable("items") }))
  const large = Number.MAX_SAFE_INTEGER
  await insert("items", { id: "a", amount: large, ratio: 0.1, label: "b" })
  await insert("items", { id: "b", amount: -large, ratio: 1e300, label: "B" })
  await insert("items", { id: "c", amount: null, ratio: null, label: null })
  await insert("items", { id: "d", amount: 0, ratio: 0, label: "é\0" })
  const list = async (column: string, direction: "asc" | "desc") =>
    (
      (await findMany("items", {
        select: ["id"],
        orderBy: [[column, direction]],
      })) as { id: string }[]
    )
      .map(({ id }) => id)
      .join("")
  assert.equal(await list("label", "asc"), "cbad")
  assert.equal(await list("label", "desc"), "dabc")
  assert.equal(await list("amount", "asc"), "cbda")
  assert.deepEqual(
    await findMany("items", {
      select: ["amount", "ratio", "label"],
      where: [["id", ["a", "d"]]],
      orderBy: [["id", "asc"]],
    }),
    [
      { amount: large, ratio: 0.1, label: "b" },
      { amount: 0, ratio: 0, label: "é\uFFFD" },
    ]
  )
  assert.deepEqual(
    await findMany("items", { select: ["id"], where: [["id", []]] }),
    []
  )
  await sql`update items set amount = 9007199254740993 where id = 'a'`.execute(
    db
  )
  await assert.rejects(
    async () => findMany("items", { select: ["amount"] }),
    /too large for a JavaScript number/
  )
})

test(
  "apps in separate schemas of one database don't see each other",
  onServer,
  async (t) => {
    const migrations = provider({ "0001_init": createTable("items") })
    const first = await openAt(t, await newSchema(t))
    const second = await openAt(t, await newSchema(t))
    await first.migrate(migrations)
    assert.deepEqual(await second.pendingMigrations(migrations), ["0001_init"])
    assert.deepEqual(await second.db.introspection.getTables(), [])
    await second.migrate(migrations)
    await first.insert("items", { id: "a" })
    assert.deepEqual(await second.findMany("items", { select: ["id"] }), [])
  }
)

test(
  "instances that start together apply each migration once",
  onServer,
  async (t) => {
    const url = await newSchema(t)
    const stores = await Promise.all([1, 2, 3].map(() => openAt(t, url)))
    let runs = 0
    const slow = provider({
      "0001_init": {
        async up(db) {
          runs++
          // Longer than an app's transaction waits for a lock.
          await sql`select pg_sleep(0.2)`.execute(db)
          await createTable("items").up(db)
        },
      },
    })
    await Promise.all(stores.map(({ migrate }) => migrate(slow)))
    assert.equal(runs, 1)
  }
)

test(
  "a ledger name that Postgres would shorten is refused",
  onServer,
  async (t) => {
    const { migrate } = await openAt(t, await newSchema(t))
    const name = `def9_module_${"long_".repeat(12)}migrations`
    await assert.rejects(
      async () =>
        migrate(provider({ "0001_init": createTable("items") }), {
          migrationTableName: name,
          migrationLockTableName: `${name}_lock`,
        }),
      /allows 63 bytes in a table name/
    )
  }
)

test("a temporary database never touches the real one", onServer, async (t) => {
  const url = await newSchema(t)
  const real = await openAt(t, url)
  const migrations = provider({ "0001_init": createTable("items") })
  const temporary = await postgres({ url }).openTemporary!()
  try {
    const { migrate, pendingMigrations, insert, db } = operations(temporary)
    await migrate(migrations)
    await insert("items", { id: "a" })
    assert.deepEqual(await pendingMigrations(migrations), [])
    const names = (await db.introspection.getTables()).map(({ name }) => name)
    assert.deepEqual(names, ["items"])
    assert.deepEqual(await real.db.introspection.getTables(), [])
  } finally {
    await temporary.close()
  }
})

test(
  "workers that claim together never get the same job",
  onServer,
  async (t) => {
    const url = await newSchema(t)
    const provider = postgresJobs()
    const logger = createLogger(defineLogger({ write() {} }))
    const stores = await Promise.all(
      [1, 2, 3, 4].map(async () => {
        const database = await postgres({ url }).open()
        t.after(() => database.close())
        return { database, jobs: await provider.open({ database, logger }) }
      })
    )
    const [{ database, jobs }] = stores
    await database.migrate!(provider.migrations!)
    const ids = Array.from({ length: 40 }, (_, index) => `job-${index}`)
    for (const id of ids)
      await jobs.enqueue({
        id,
        name: "mail",
        input: {},
        runAt: 1,
        maxAttempts: 1,
      })
    const claimed = await Promise.all(
      [...stores, ...stores, ...stores].map(({ jobs }) =>
        jobs.claim({ now: 2, limit: 5, leaseMs: 1_000, names: ["mail"] })
      )
    )
    const found = claimed.flat().map(({ id }) => id)
    assert.ok(found.length >= 20, `only ${found.length} jobs claimed`)
    assert.equal(new Set(found).size, found.length)
  }
)
