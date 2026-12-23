import assert from "node:assert/strict"
import { AsyncLocalStorage } from "node:async_hooks"
import { test, type TestContext } from "node:test"

import {
  defineConfig,
  defineContract,
  defineModule,
  mutation,
  successOutput,
} from "@def9/core"
import { addEntityColumns, type Migration } from "@def9/core/migrations"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineService,
} from "@def9/core/server"
import { onPostgres, testDatabase } from "@def9/test-support"
import { z } from "zod"

const success = { success: true as const }

/** A module with one table, whose run operation does what the test asks. */
function counterModule<const Id extends string>(id: Id) {
  const module = defineModule({
    id,
    contract: defineContract({
      operations: {
        run: mutation({
          auth: "public",
          input: z.object({}),
          output: successOutput,
        }),
      },
    }),
    migrations: async () => ({
      default: {
        "0001_init": {
          async up(db) {
            await db.schema
              .createTable(`${id}__rows`)
              .$call(addEntityColumns)
              .addColumn("title", "text", (column) => column.notNull().unique())
              .execute()
          },
        } satisfies Migration,
      },
    }),
  })
  const rowsModel = defineModel(module, {
    name: "rows",
    schema: z.object({
      id: z.string(),
      title: z.string(),
      createdAt: z.string(),
      updatedAt: z.string(),
    }),
    primaryKey: { column: "id" },
  })
  // Module-wide, so requests share its models and must not share transactions.
  const rows = defineService(module, {
    lifetime: "module",
    setup: ({ model, transaction }) => {
      const access = model(rowsModel)
      return {
        transaction,
        add: (title: string) => access.create({ title }),
        rename: (id: string, title: string) => access.update(id, { title }),
        all: () => access.findMany({ select: ["id", "title"] }),
        async titles() {
          const found = await access.findMany({
            select: ["title"],
            orderBy: [["title", "asc"]],
          })
          return found.map(({ title }) => title)
        },
      }
    },
  })
  return { module, rows }
}

const first = counterModule("first")
const second = counterModule("second")
type Rows = (typeof first.rows)["setup"] extends (
  context: never
) => infer Instance
  ? Instance
  : never

/** A promise the test settles itself. */
function signal() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

async function start(t: TestContext) {
  let task: (rows: Rows, callSecond: () => Promise<unknown>) => Promise<unknown>
  const app = createApp(
    defineConfig({
      database: testDatabase(),
      modules: [first.module, second.module],
    }),
    defineHandlers(first.module, {
      async run({ use, api }) {
        await task(use(first.rows), () => api(second.module).run({}))
        return success
      },
    }),
    defineHandlers(second.module, {
      async run({ use }) {
        await use(second.rows).add("second")
        return success
      },
    })
  )
  t.after(() => app.close())
  await app.start()
  /** Runs a task in a request of its own. */
  return async <Result>(
    work: (rows: Rows, callSecond: () => Promise<unknown>) => Promise<Result>
  ) => {
    let result!: Result
    task = async (...args) => (result = await work(...args))
    await app.api(first.module).asSystem("test").run({})
    return result
  }
}

const boom = new Error("boom")

test("a transaction stores every write or none", async (t) => {
  const run = await start(t)
  const kept = await run((rows) =>
    rows.transaction(async () => {
      await rows.add("a")
      await rows.add("b")
      return rows.titles()
    })
  )
  assert.deepEqual(kept, ["a", "b"])
  await run(async (rows) => {
    await assert.rejects(
      rows.transaction(async () => {
        await rows.add("c")
        assert.deepEqual(await rows.titles(), ["a", "b", "c"])
        throw boom
      }),
      boom
    )
    // A refused write that the callback lets through undoes the others.
    await assert.rejects(
      rows.transaction(async () => {
        await rows.add("d")
        await rows.add("a")
      }),
      { name: "UniqueConflictError" }
    )
    assert.deepEqual(await rows.titles(), ["a", "b"])
    // One it handles doesn't.
    await rows.transaction(async () => {
      await rows.add("e")
      await assert.rejects(rows.add("a"))
    })
    assert.deepEqual(await rows.titles(), ["a", "b", "e"])
  })
})

test("a transaction inside another is part of it", async (t) => {
  const run = await start(t)
  await run(async (rows) => {
    await rows.transaction(async () => {
      await rows.transaction(() => rows.add("inner"))
      await rows.add("outer")
    })
    await assert.rejects(
      rows.transaction(async () => {
        await rows.transaction(() => rows.add("undone"))
        throw boom
      }),
      boom
    )
    await assert.rejects(
      rows.transaction(async () => {
        await rows
          .transaction(async () => {
            await rows.add("half")
            throw boom
          })
          .catch(() => {})
        await rows.add("after")
      }),
      (error: Error) =>
        /rolled back, because one inside it failed/.test(error.message) &&
        error.cause === boom
    )
    assert.deepEqual(await rows.titles(), ["inner", "outer"])
  })
})

test("other requests never see or join an open transaction", async (t) => {
  const run = await start(t)
  const opened = signal()
  const finish = signal()
  const failing = run((rows) =>
    rows.transaction(async () => {
      await rows.add("undone")
      opened.resolve()
      await finish.promise
      throw boom
    })
  )
  const failed = assert.rejects(failing, boom)
  await opened.promise
  const seen = run(async (rows) => {
    const before = await rows.titles()
    await rows.add("kept")
    return before
  })
  setTimeout(finish.resolve, 20)
  await failed
  assert.deepEqual(await seen, [])
  assert.deepEqual(await run((rows) => rows.titles()), ["kept"])

  // Each reads, waits and writes, so overlapping ones would all add "1".
  await run((rows) =>
    Promise.all(
      Array.from({ length: 5 }, () =>
        rows.transaction(async () => {
          const { length } = await rows.titles()
          await new Promise((resolve) => setTimeout(resolve, 1))
          await rows.add(`${length}`)
        })
      )
    )
  )
  assert.deepEqual(await run((rows) => rows.titles()), [
    "1",
    "2",
    "3",
    "4",
    "5",
    "kept",
  ])
})

test("calls that can't be part of the transaction fail instead of hanging", async (t) => {
  const run = await start(t)
  await run(async (rows, callSecond) => {
    await assert.rejects(
      rows.transaction(async () => {
        await rows.add("undone")
        await callSecond()
      }),
      /Module second can't use the database inside a transaction of module first/
    )
    assert.deepEqual(await rows.titles(), [])
    await callSecond()

    let late!: Promise<unknown>
    await rows.transaction(async () => {
      late = new Promise((resolve) => setTimeout(resolve, 5)).then(() =>
        rows.add("late")
      )
      late.catch(() => {})
    })
    await assert.rejects(late, /after its transaction ended/)
    assert.deepEqual(await rows.titles(), [])
  })
})

test("a stuck transaction rolls back and frees the database", async (t) => {
  const run = await start(t)
  let resume!: () => void
  const stuck = run((rows) =>
    rows.transaction(
      async () => {
        await rows.add("undone")
        await new Promise<void>((resolve) => (resume = resolve))
        await rows.add("too late")
      },
      { timeoutMs: 30 }
    )
  )
  await assert.rejects(stuck, /module first was rolled back after 30 ms/)
  await run((rows) => rows.add("kept"))
  // The callback is still running, and can't write any more.
  resume()
  await new Promise((resolve) => setTimeout(resolve, 10))
  assert.deepEqual(await run((rows) => rows.titles()), ["kept"])
  await run((rows) =>
    assert.rejects(rows.transaction(async () => {}, { timeoutMs: 0 }))
  )
})

test("a call that lost its transaction can't block the app for good", async (t) => {
  const run = await start(t)
  // Runs a call as a queue or pool created outside the transaction would.
  const outside = AsyncLocalStorage.snapshot()
  await run(async (rows) => {
    const waiting = rows.transaction(
      async () => {
        await rows.add("inside")
        await outside(() => rows.add("outside"))
      },
      { timeoutMs: onPostgres ? undefined : 30 }
    )
    // It was never part of the transaction. Postgres runs it at once on another
    // connection. SQLite has one, so there it waits until the transaction ends.
    if (onPostgres) await waiting
    else await assert.rejects(waiting, /rolled back after 30 ms/)
    assert.deepEqual(
      await rows.titles(),
      onPostgres ? ["inside", "outside"] : ["outside"]
    )
  })
})

test("many transactions at once never lose or invent anything", async (t) => {
  const run = await start(t)
  const accounts = 5
  const starting = 100
  // Titles are unique, so each starts with its account's number.
  const balance = (title: string) => Number(title.split(":")[1])
  const total = (rows: { title: string }[]) =>
    rows.reduce((sum, { title }) => sum + balance(title), 0)
  await run(async (rows) => {
    for (let index = 0; index < accounts; index++) {
      await rows.add(`${index}:${starting}`)
    }
    const pause = () => new Promise((resolve) => setImmediate(resolve))
    let failures = 0
    const transfers = Array.from({ length: 400 }, async (_, index) => {
      const move = rows.transaction(async () => {
        const found = await rows.all()
        const from = found[index % accounts]
        const to = found[(index * 3 + 1) % accounts]
        const set = (row: typeof from, amount: number) =>
          rows.rename(
            row.id,
            `${row.title.split(":")[0]}:${balance(row.title) + amount}`
          )
        if (from.id === to.id) return
        await set(from, -1)
        await pause()
        if (index % 4 === 0) throw boom
        await set(to, 1)
      })
      await move.catch((error) => {
        assert.equal(error, boom)
        failures++
      })
    })
    const reads = Array.from({ length: 200 }, async () => {
      await pause()
      assert.equal(total(await rows.all()), accounts * starting)
    })
    await Promise.all([...transfers, ...reads])
    assert.ok(failures > 50)
    assert.equal(total(await rows.all()), accounts * starting)
  })
})
