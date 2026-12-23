import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineLogger,
  defineModule,
  event,
  mutation,
  on,
  successOutput,
} from "@def9/core"
import {
  ForeignKeyConflictError,
  UniqueConflictError,
  type DatabaseProvider,
} from "@def9/core/adapters"
import { createApp, defineHandlers, defineService } from "@def9/core/server"
import { postgres, postgresJobs } from "@def9/postgres"
import { sql } from "kysely"
import { z } from "zod"

import { newSchema, onServer, openAt, signal } from "./support/database.ts"

/** Opens a schema with admins, whose names are unique, and their notes. */
async function setUp(t: TestContext) {
  const store = await openAt(t, await newSchema(t))
  await store.db.schema
    .createTable("admins")
    .addColumn("id", "text", (column) => column.primaryKey())
    .addColumn("name", "text", (column) => column.unique())
    .addColumn("active", "integer")
    .execute()
  await store.db.schema
    .createTable("notes")
    .addColumn("id", "text", (column) => column.primaryKey())
    .addColumn("adminId", "text", (column) => column.references("admins.id"))
    .execute()
  const names = async () => {
    const rows = await store.db
      .selectFrom("admins")
      .select("name")
      .orderBy("name")
      .execute()
    return rows.map(({ name }) => name)
  }
  return { ...store, names }
}

test(
  "two transactions that each need the other's row leave one of them",
  onServer,
  async (t) => {
    const { insert, transaction, db } = await setUp(t)
    await insert("admins", { id: "a", name: "Ada", active: 1 })
    await insert("admins", { id: "b", name: "Bo", active: 1 })
    const bothRead = signal()
    let read = 0
    let runs = 0
    /** Steps down unless that leaves nobody, as the last two admins might at once. */
    const stepDown = (id: string) =>
      transaction(async ({ findMany, update }) => {
        runs++
        const active = z.array(z.unknown()).parse(
          await findMany!("admins", {
            select: ["id"],
            where: [["active", 1]],
          })
        )
        if (++read === 2) bothRead.resolve()
        await bothRead.promise
        if (active.length < 2) throw new Error("the last one stays")
        await update!("admins", [["id", id]], { active: 0 })
      })
    const results = await Promise.allSettled([stepDown("a"), stepDown("b")])
    assert.deepEqual(results.map(({ status }) => status).sort(), [
      "fulfilled",
      "rejected",
    ])
    assert.equal(runs, 3)
    const left = await db
      .selectFrom("admins")
      .select("id")
      .where("active", "=", 1)
      .execute()
    assert.equal(left.length, 1)
  }
)

test(
  "a transaction that hides a conflict from the adapter still runs again",
  onServer,
  async (t) => {
    const { insert, update, transaction, db } = await setUp(t)
    await insert("admins", { id: "a", name: "Ada", active: 0 })
    let runs = 0
    await transaction(async (rows) => {
      runs++
      await rows.findMany!("admins", { select: ["active"] })
      if (runs === 1) await update("admins", [["id", "a"]], { active: 5 })
      try {
        await rows.update!("admins", [["id", "a"]], { name: `Run ${runs}` })
      } catch {
        // A module that ignores a failed write must not commit half its work.
      }
    })
    assert.equal(runs, 2)
    assert.deepEqual(await db.selectFrom("admins").selectAll().execute(), [
      { id: "a", name: "Run 2", active: 5 },
    ])
  }
)

test(
  "a duplicate that the transaction can't see yet starts it again",
  onServer,
  async (t) => {
    const { insert, transaction, names } = await setUp(t)
    let runs = 0
    await transaction(async (rows) => {
      runs++
      const exists = async () => {
        const found = z.array(z.unknown()).parse(
          await rows.findMany!("admins", {
            select: ["id"],
            where: [["name", "Ada"]],
          })
        )
        return found.length > 0
      }
      if (await exists()) return
      // Another instance adds the same row first.
      if (runs === 1) await insert("admins", { id: "a", name: "Ada" })
      try {
        await rows.insert!("admins", { id: "b", name: "Ada" })
      } catch (error) {
        // As auth does when two instances add the same role.
        if (!(await exists())) throw error
      }
    })
    assert.equal(runs, 2)
    assert.deepEqual(await names(), ["Ada"])
  }
)

test(
  "a refused write says why, and the rest of its transaction stays",
  onServer,
  async (t) => {
    const { insert, update, transaction, names } = await setUp(t)
    await insert("admins", { id: "a", name: "Ada" })
    const duplicateName = (error: unknown) =>
      error instanceof UniqueConflictError &&
      error.table === "admins" &&
      error.columns.join() === "name"
    await assert.rejects(
      async () => insert("admins", { id: "b", name: "Ada" }),
      duplicateName
    )
    let runs = 0
    await transaction(async (rows) => {
      runs++
      await rows.insert!("admins", { id: "b", name: "Bo" })
      await assert.rejects(
        async () => rows.insert!("admins", { id: "c", name: "Ada" }),
        duplicateName
      )
      await assert.rejects(
        async () => rows.update!("admins", [["id", "b"]], { name: "Ada" }),
        duplicateName
      )
      await assert.rejects(
        async () => rows.insert!("notes", { id: "n", adminId: "nobody" }),
        ForeignKeyConflictError
      )
      await rows.insert!("admins", { id: "d", name: "Di" })
    })
    assert.equal(runs, 1)
    assert.deepEqual(await names(), ["Ada", "Bo", "Di"])
    await insert("notes", { id: "n", adminId: "a" })
    await assert.rejects(
      async () => update("admins", [["id", "a"]], { id: "z" }),
      ForeignKeyConflictError
    )
  }
)

test(
  "a dropped connection fails its transaction once, and the next one works",
  onServer,
  async (t) => {
    const { transaction, db, names } = await setUp(t)
    let runs = 0
    await assert.rejects(async () =>
      transaction(async (rows) => {
        runs++
        await rows.insert!("admins", { id: "a", name: "Ada" })
        await sql`select pg_terminate_backend(pid) from pg_stat_activity
        where state = 'idle in transaction' and query like '%def9_write%'
          and pid in (select pid from pg_locks where relation = 'admins'::regclass)`.execute(
          db
        )
        await rows.insert!("admins", { id: "b", name: "Bo" })
      })
    )
    assert.equal(runs, 1)
    assert.deepEqual(await names(), [])
    await transaction(async (rows) => {
      await rows.insert!("admins", { id: "c", name: "Cy" })
    })
    assert.deepEqual(await names(), ["Cy"])
  }
)

/** Makes the first transaction lose, as a conflict with another instance would. */
function losesOnce(
  provider: DatabaseProvider,
  other: Awaited<ReturnType<typeof openAt>>
): DatabaseProvider {
  let lose = true
  return {
    ...provider,
    async open() {
      const connection = await provider.open()
      const { transaction } = connection
      return {
        ...connection,
        transaction: async (callback) =>
          transaction!(async (rows) => {
            await rows.findMany!("def9_probe", { select: ["id"] })
            await callback(rows)
            if (!lose) return
            lose = false
            await other.insert("def9_probe", { id: "a" })
            await rows.insert!("def9_probe", { id: "a" })
          }),
      }
    },
  }
}

test(
  "an event from a transaction that ran twice arrives once",
  onServer,
  async (t) => {
    const orders = defineModule({
      id: "orders",
      contract: defineContract({
        events: { placed: event({ payload: z.object({ run: z.number() }) }) },
        operations: {
          place: mutation({
            auth: "public",
            input: z.object({}),
            output: successOutput,
          }),
        },
      }),
    })
    const url = await newSchema(t)
    const other = await openAt(t, url)
    await other.db.schema
      .createTable("def9_probe")
      .addColumn("id", "text", (column) => column.primaryKey())
      .execute()
    let runs = 0
    const placing = defineService(orders, {
      setup: ({ events, transaction }) => ({
        place: () =>
          transaction(async () => {
            runs++
            await events.emit(orders.contract.events.placed, { run: runs })
          }),
      }),
    })
    const received: number[] = []
    const app = createApp(
      defineConfig({
        logger: defineLogger({ write() {} }),
        database: losesOnce(postgres({ url }), other),
        jobs: { store: postgresJobs(), worker: false },
        modules: [orders],
        listeners: [
          on(orders.contract.events.placed, {
            name: "ship",
            run: async ({ run }) => {
              received.push(run)
            },
          }),
        ],
      }),
      defineHandlers(orders, {
        async place({ use }) {
          await use(placing).place()
          return { success: true as const }
        },
      })
    )
    t.after(() => app.close())
    await app.start()
    await app.api(orders).asSystem("test").place({})
    assert.equal(runs, 2)
    assert.equal(await app.jobs.run(), 1)
    assert.deepEqual(received, [2])
  }
)
