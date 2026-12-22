import assert from "node:assert/strict"
import { test } from "node:test"

import type { JobStore } from "@def9/core/adapters"

const base = 1_000_000

function job(id: string, overrides: { name?: string; runAt?: number } = {}) {
  return {
    id,
    name: overrides.name ?? "mail.send",
    input: { to: id, tags: ["a"] },
    runAt: overrides.runAt ?? base,
    maxAttempts: 3,
  }
}

const claimAt = (store: JobStore, now: number, limit = 10, leaseMs = 1_000) =>
  store.claim({ now, limit, leaseMs, names: ["mail.send", "mail.digest"] })

/**
 * Checks a job store against the contract every store must meet. Call it in
 * a test file with a function that opens an empty store.
 */
export function testJobStore(label: string, open: () => Promise<JobStore>) {
  test(`${label}: claims due jobs once, oldest first, with their JSON input`, async () => {
    const store = await open()
    await store.enqueue(job("late", { runAt: base + 10 }))
    await store.enqueue(job("early", { runAt: base - 10 }))
    await store.enqueue(job("future", { runAt: base + 5_000 }))
    await store.enqueue(job("other", { name: "mail.other" }))

    const claimed = await claimAt(store, base + 10, 10, 60_000)
    assert.deepEqual(
      claimed.map(({ id, attempts }) => [id, attempts]),
      [
        ["early", 1],
        ["late", 1],
      ]
    )
    assert.deepEqual(claimed[0].input, { to: "early", tags: ["a"] })
    assert.equal(claimed[0].maxAttempts, 3)
    assert.deepEqual(await claimAt(store, base + 10), [])
    assert.deepEqual(
      (await claimAt(store, base + 5_000, 1)).map(({ id }) => id),
      ["future"]
    )
    await store.close?.()
  })

  test(`${label}: honors the limit and hands a job on once its lease ends`, async () => {
    const store = await open()
    for (const id of ["a", "b", "c"]) await store.enqueue(job(id))
    assert.equal((await claimAt(store, base, 2)).length, 2)
    assert.equal((await claimAt(store, base, 2)).length, 1)
    const reclaimed = await claimAt(store, base + 1_000, 10)
    assert.equal(reclaimed.length, 3)
    assert.ok(reclaimed.every(({ attempts }) => attempts === 2))
    await store.close?.()
  })

  test(`${label}: completes, retries and fails only the try that holds the job`, async () => {
    const store = await open()
    await store.enqueue(job("done"))
    await store.enqueue(job("again"))
    await store.enqueue(job("broken"))
    await claimAt(store, base)

    // A try whose lease another claim took over changes nothing.
    await store.complete("done", 0)
    await store.retry("again", 7, { runAt: base, error: "stale" })
    await store.fail("broken", 7, { error: "stale" })
    assert.equal((await claimAt(store, base)).length, 0)

    await store.complete("done", 1)
    await store.retry("again", 1, { runAt: base + 50, error: "timeout" })
    await store.fail("broken", 1, { error: "bad input" })
    assert.deepEqual(await claimAt(store, base + 49), [])
    const retried = await claimAt(store, base + 5_000)
    assert.deepEqual(
      retried.map(({ id, attempts }) => [id, attempts]),
      [["again", 2]]
    )
    await store.close?.()
  })

  test(`${label}: gives each schedule slot to one caller`, async () => {
    const store = await open()
    const results = await Promise.all(
      Array.from({ length: 5 }, () => store.claimSchedule("mail.digest", base))
    )
    assert.equal(results.filter(Boolean).length, 1)
    assert.equal(await store.claimSchedule("mail.digest", base - 60_000), false)
    assert.equal(await store.claimSchedule("mail.digest", base + 60_000), true)
    assert.equal(await store.claimSchedule("mail.other", base), true)
    await store.close?.()
  })

  test(`${label}: simultaneous claims never share a job`, async () => {
    const store = await open()
    for (let index = 0; index < 20; index++)
      await store.enqueue(job(`j${index}`))
    const batches = await Promise.all(
      Array.from({ length: 6 }, () => claimAt(store, base, 4))
    )
    const ids = batches.flat().map(({ id }) => id)
    assert.equal(ids.length, 20)
    assert.equal(new Set(ids).size, 20)
    await store.close?.()
  })
}
