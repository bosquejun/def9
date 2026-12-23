// What a database needs from extensions: tables in the right order, and answers
// to repeated requests that an extension can't get in the way of.
import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import {
  before,
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  query,
} from "@def9/core"
import type { Migration } from "@def9/core/migrations"
import {
  applyPendingMigrations,
  defineHandlers,
  pendingMigrations,
  type AdditionHandlers,
} from "@def9/core/server"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

import { orders, startOrders } from "./support/orders.ts"

async function folder(t: TestContext) {
  const directory = await mkdtemp(join(tmpdir(), "def9-extensions-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  return directory
}

const none = defineContract({ operations: {} })

/** Creates a table, whose rows may belong to those of another module's table. */
const createTable =
  (name: string, parent?: string) =>
  async (): Promise<{ default: unknown }> => {
    const migration: Migration = {
      async up(db) {
        const table = db.schema
          .createTable(name)
          .addColumn("id", "text", (column) => column.primaryKey())
        if (parent === undefined) return table.execute()
        await table
          .addColumn("parentId", "text", (column) =>
            column.references(`${parent}.id`)
          )
          .execute()
      },
    }
    return { default: { "0001_init": migration } }
  }

test("tables of a module come before those of the extensions that add to it", async (t) => {
  const list = query({
    auth: "public",
    input: z.object({}),
    output: z.object({}),
  })
  const contract = defineContract({ operations: { list } })
  const users = defineModule({
    id: "users",
    contract,
    migrations: createTable("users"),
  })
  const profiles = defineModule({
    id: "profiles",
    contract,
    adds: { card: before(users, "list") },
    migrations: createTable("profiles", "users"),
  })
  // An extension can add to another one.
  const badges = defineModule({
    id: "badges",
    contract: none,
    adds: { check: before(profiles, "list") },
    migrations: createTable("badges", "profiles"),
  })
  const other = defineModule({
    id: "other",
    contract: none,
    migrations: createTable("other"),
  })

  for (const modules of [
    [badges(), other(), profiles(), users()],
    // Turned off, they still have their tables.
    [
      { ...badges(), adds: { check: false } },
      other(),
      { ...profiles(), adds: { card: false } },
      users(),
    ],
  ] as const) {
    const config = defineConfig({
      database: testDatabase({ directory: await folder(t) }),
      logger: defineLogger({ write() {} }),
      modules: [...modules],
    })
    const expected = ["users", "profiles", "badges", "other"].map((source) => ({
      source,
      name: "0001_init",
    }))
    assert.deepEqual(await pendingMigrations(config), expected)
    // Postgres refuses a foreign key to a table that isn't there yet.
    assert.deepEqual(await applyPendingMigrations(config), expected)
  }
})

const gate = defineModule({
  id: "gate",
  contract: none,
  adds: { check: before(orders, "place") },
  server: async (): Promise<unknown> => ({
    default: defineHandlers(
      gate,
      {},
      { adds: { check: (context) => check(context) } }
    ),
  }),
})
type Check = AdditionHandlers<typeof gate>["check"]
let check: Check = () => {}

test("a request that an extension stopped leaves its Idempotency-Key unused", async (t) => {
  const { app, send, runs } = await startOrders(await folder(t), undefined, {
    extensions: [gate()],
  })
  t.after(() => app.close())
  let asked = 0
  const answerWith = (step: Check) => {
    check = (context) => {
      asked++
      return step(context)
    }
  }

  answerWith(({ refuse }) => refuse("Closed for today."))
  const refused = {
    kind: "extension_refused",
    extension: "gate.check",
    reason: "Closed for today.",
  }
  assert.deepEqual(await send("key"), refused)
  assert.deepEqual(await send("key"), refused)
  answerWith(() => {
    throw new Error("No connection")
  })
  assert.equal((await send("key")).kind, "extension_failed")
  assert.equal(asked, 3)
  assert.deepEqual(runs(), [])

  // Asking again with the same key works once nothing is in the way.
  answerWith(() => {})
  const placed = await send("key")
  assert.equal(placed.kind, "success")
  assert.equal(placed.replayed, undefined)
  assert.deepEqual(runs(), ["book"])

  // The order is placed, so whoever asks again must hear about it.
  answerWith(({ refuse }) => refuse("Closed for today."))
  assert.deepEqual(await send("key"), { ...placed, replayed: true })
  assert.equal(asked, 4)
  assert.deepEqual(await send("another"), refused)
  assert.deepEqual(runs(), ["book"])
})
