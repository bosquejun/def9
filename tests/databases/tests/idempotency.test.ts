import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"
import { fileURLToPath } from "node:url"

import { bind } from "@def9/core"
import { openTestDatabase } from "@def9/test-support"

import { buyers, orders, startOrders, type Moment } from "./support/orders.ts"

function folder(t: TestContext) {
  const directory = mkdtempSync(join(tmpdir(), "def9-idempotency-"))
  t.after(() => rmSync(directory, { recursive: true, force: true }))
  return directory
}

async function start(
  t: TestContext,
  directory = folder(t),
  ...options: Parameters<typeof startOrders> extends [string, ...infer Rest]
    ? Rest
    : never
) {
  const started = await startOrders(directory, ...options)
  t.after(() => started.app.close())
  return started
}

type Keys = {
  def9_idempotency_keys: { startedAt: number; expiresAt: number; id: string }
  orders: { id: string; item: string }
}

/** Looks at the tables, and changes them, without the app. */
async function behind<Result>(
  directory: string,
  task: (
    db: Awaited<ReturnType<typeof openTestDatabase<Keys>>>["db"]
  ) => Promise<Result>
) {
  const { db, close } = await openTestDatabase<Keys>(directory)
  try {
    return await task(db)
  } finally {
    await close()
  }
}

/** Makes every request with a key look like it started long ago. */
const age = (directory: string) =>
  behind(directory, (db) =>
    db.updateTable("def9_idempotency_keys").set({ startedAt: 0 }).execute()
  )
const stored = (directory: string) =>
  behind(directory, async (db) =>
    (await db.selectFrom("orders").select("item").execute()).map(
      ({ item }) => item
    )
  )

/** A promise the test settles itself. */
function signal() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}

test("requests at the same moment with one key run the operation once", async (t) => {
  const directory = folder(t)
  // Two copies of the app on one database, as behind a load balancer.
  const [first, second] = [await start(t, directory), await start(t, directory)]
  const answers = await Promise.all(
    Array.from({ length: 20 }, (_, index) =>
      (index % 2 ? first : second).send("one")
    )
  )
  assert.deepEqual(first.runs(), ["book"])
  assert.equal((await stored(directory)).length, 1)

  const original = answers.filter(
    ({ kind, replayed }) => kind === "success" && !replayed
  )
  assert.equal(original.length, 1)
  for (const answer of answers) {
    if (answer.kind === "request_in_progress") continue
    assert.deepEqual({ ...answer, replayed: undefined }, {
      ...original[0],
      replayed: undefined,
    } as object)
  }
  // Whoever came too early gets the answer by asking again.
  assert.deepEqual(await second.send("one"), { ...original[0], replayed: true })
  assert.deepEqual(first.runs(), ["book"])
})

for (const [moment, saved] of [
  ["before", false],
  ["during", false],
  ["after", true],
] satisfies [Moment, boolean][]) {
  test(`stopping the app ${moment} the transaction never runs the operation twice`, async (t) => {
    const directory = folder(t)
    const child = spawn(
      process.execPath,
      [
        fileURLToPath(new URL("./support/stop-app.ts", import.meta.url)),
        directory,
        moment,
      ],
      { stdio: ["ignore", "inherit", "inherit"] }
    )
    const [, signal] = await once(child, "exit")
    assert.equal(signal, "SIGKILL")

    const { send, runs } = await start(t, directory)
    // For the first minute, nobody can tell a stopped app from a slow one.
    assert.deepEqual(await send("stopped"), { kind: "request_in_progress" })
    await age(directory)
    for (let tries = 0; tries < 3; tries++) {
      assert.deepEqual(await send("stopped"), {
        kind: "outcome_unknown",
        saved,
      })
    }
    assert.deepEqual(runs(), ["book"])
    assert.equal((await stored(directory)).length, saved ? 1 : 0)

    // The caller has looked, and decides to order after all.
    assert.equal((await send("another")).kind, "success")
    assert.equal((await stored(directory)).length, saved ? 2 : 1)
  })
}

test("a key belongs to one caller, tenant and operation", async (t) => {
  const directory = folder(t)
  const { send, runs } = await start(t, directory)
  const mine = await send("shared")
  assert.equal(mine.kind, "success")
  const others = [
    await send("shared", undefined, { who: "bob" }),
    await send("shared", undefined, { tenant: "acme" }),
    await send("shared", undefined, { tenant: "globex" }),
    await send("shared", undefined, { operation: "reorder" }),
  ]
  const ids = [mine, ...others].map((answer) => {
    assert.equal(answer.kind, "success")
    assert.equal(answer.replayed, undefined)
    return (answer.data as { id: string }).id
  })
  assert.equal(new Set(ids).size, 5)
  assert.equal(runs().length, 4)
  assert.deepEqual(await send("shared"), { ...mine, replayed: true })
})

test("a replay needs the permission the operation needs", async (t) => {
  const { send } = await start(t)
  const first = await send("kept")
  t.after(() => buyers.add("alice"))
  buyers.delete("alice")
  assert.deepEqual(await send("kept"), { kind: "forbidden" })
  assert.deepEqual(await send("kept", undefined, { who: "" }), {
    kind: "unauthenticated",
  })
  buyers.add("alice")
  assert.deepEqual(await send("kept"), { ...first, replayed: true })
})

test("answers a repeat with the error the operation declared", async (t) => {
  const { send, runs } = await start(t)
  const refused = await send("gone", { item: "sold out" })
  assert.deepEqual(refused, {
    kind: "operation_error",
    code: "SOLD_OUT",
    message: "Sold out",
    errorKind: "conflict",
    details: { item: "x" },
  })
  assert.deepEqual(await send("gone", { item: "sold out" }), {
    ...refused,
    replayed: true,
  })
  assert.deepEqual(runs(), ["sold out"])
})

test("a repeat gets the failure of a gap, since the operation ran", async (t) => {
  const directory = folder(t)
  let asked = 0
  const { send, runs } = await start(t, directory, undefined, {
    bindings: [
      bind(orders.contract.gaps.ship, async () => {
        asked++
        throw new Error("The courier is closed")
      }),
    ],
  })
  const failed = await send("shipped")
  assert.deepEqual(failed, { kind: "gap_failed", gap: "orders.ship" })
  // The order is stored, so running the operation again would place another.
  assert.deepEqual(await send("shipped"), { ...failed, replayed: true })
  assert.equal(asked, 1)
  assert.deepEqual(runs(), ["book"])
  assert.deepEqual(await stored(directory), ["book"])
})

test("tells other input apart, but not the order of its fields", async (t) => {
  const { send, runs } = await start(t)
  const first = await send("input", { item: "book", note: "gift" })
  assert.deepEqual(await send("input", { note: "gift", item: "book" }), {
    ...first,
    replayed: true,
  })
  assert.deepEqual(await send("input", { item: "book" }), {
    kind: "idempotency_key_reused",
  })
  assert.deepEqual(runs(), ["book"])
})

test("a request refused before the handler leaves its key unused", async (t) => {
  const { send, runs } = await start(t)
  assert.equal((await send("fixed", { item: "" })).kind, "invalid_input")
  assert.equal(
    (await send("fixed", undefined, { who: "eve" })).kind,
    "forbidden"
  )
  assert.deepEqual(runs(), [])
  assert.equal((await send("fixed")).kind, "success")
})

test("refuses keys it can't honor", async (t) => {
  const { send, runs } = await start(t)
  assert.deepEqual(await send("key", undefined, { operation: "preview" }), {
    kind: "idempotency_not_supported",
  })
  for (const key of ["", " ", "a b", "é", "a\nb", "x".repeat(256)]) {
    assert.deepEqual(await send(key), { kind: "idempotency_key_invalid" })
  }
  assert.deepEqual(runs(), [])
  assert.equal((await send("x".repeat(255))).kind, "success")
  // Without a key, every request runs.
  await send(undefined)
  await send(undefined)
  assert.equal(runs().length, 3)
})

test("an unexpected error leaves the outcome open, and says what was saved", async (t) => {
  const directory = folder(t)
  const failure = new Error("boom")
  const { send, runs } = await start(t, directory, (moment, item) => {
    if (item === moment) throw failure
  })
  for (const [moment, saved] of [
    ["before", false],
    ["during", false],
    ["after", true],
  ] as const) {
    const first = await send(moment, { item: moment })
    assert.deepEqual(first, { kind: "outcome_unknown", saved, cause: failure })
    // The error is for the log of the request that failed.
    assert.deepEqual(await send(moment, { item: moment }), {
      kind: "outcome_unknown",
      saved,
    })
  }
  assert.deepEqual(runs(), ["before", "during", "after"])
  assert.deepEqual(await stored(directory), ["after"])
  // Callers without a key still get the error itself.
  await assert.rejects(send(undefined, { item: "before" }), failure)
})

test("a slow request that finishes after all gives repeats its answer", async (t) => {
  const directory = folder(t)
  const gate = signal()
  const reached = signal()
  const { send, runs } = await start(t, directory, async (moment) => {
    if (moment !== "before") return
    reached.resolve()
    await gate.promise
  })
  const slow = send("slow")
  await reached.promise
  assert.deepEqual(await send("slow"), { kind: "request_in_progress" })
  await age(directory)
  assert.deepEqual(await send("slow"), {
    kind: "outcome_unknown",
    saved: false,
  })
  gate.resolve()
  const answer = await slow
  assert.equal(answer.kind, "success")
  assert.deepEqual(await send("slow"), { ...answer, replayed: true })
  assert.deepEqual(runs(), ["book"])
})

test("a key counts as new once its time is over", async (t) => {
  const directory = folder(t)
  const { send, runs, app } = await start(t, directory, undefined, {
    idempotency: { keepFor: "2h" },
  })
  const keys = () =>
    behind(directory, (db) =>
      db
        .selectFrom("def9_idempotency_keys")
        .select(["id", "startedAt", "expiresAt"])
        .execute()
    )
  await send("old")
  const [row] = await keys()
  assert.equal(row.expiresAt - row.startedAt, 2 * 60 * 60_000)
  assert.match(row.id, /^[0-9a-f]{64}$/)

  await behind(directory, (db) =>
    db.updateTable("def9_idempotency_keys").set({ expiresAt: 1 }).execute()
  )
  const again = await send("old", { item: "pen" })
  assert.equal(again.kind, "success")
  assert.equal(again.replayed, undefined)
  assert.deepEqual(runs(), ["book", "pen"])

  // The hourly cleanup deletes what expired, and nothing else.
  await send("current")
  await behind(directory, (db) =>
    db
      .updateTable("def9_idempotency_keys")
      .set({ expiresAt: 1 })
      .where("id", "=", row.id)
      .execute()
  )
  assert.equal((await keys()).length, 2)
  await app.jobs.run({ now: new Date(Date.now() + 61 * 60_000) })
  const left = await keys()
  assert.equal(left.length, 1)
  assert.notEqual(left[0].id, row.id)
})

test("an idempotent operation can't change the session", async (t) => {
  const { send } = await start(t)
  await assert.rejects(
    send(undefined, {}, { operation: "signIn" }),
    /orders\.signIn is idempotent.*can't change the session/
  )
})
