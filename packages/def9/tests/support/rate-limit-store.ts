import assert from "node:assert/strict"
import type { TestContext } from "node:test"

import type { RateLimitStore } from "@def9/core/adapters"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What every rate limit store must do, whichever adapter provides it. */
export async function testRateLimitStore(
  t: TestContext,
  open: () => Promise<RateLimitStore> | RateLimitStore
) {
  const store = await open()
  t.after(() => store.close?.())

  await t.test("adds and subtracts within one window", async () => {
    const before = Date.now()
    const first = await store.add("window", 1, 60_000)
    assert.equal(first.count, 1)
    assert.ok(first.resetAt >= before + 59_000)
    const second = await store.add("window", 1, 90_000)
    assert.deepEqual(second, { count: 2, resetAt: first.resetAt })
    assert.equal((await store.add("window", -1, 60_000)).count, 1)
    assert.equal((await store.add("other", 1, 60_000)).count, 1)
  })

  await t.test(
    "never goes below zero or starts a window by subtracting",
    async () => {
      assert.equal((await store.add("floor", -1, 60_000)).count, 0)
      assert.equal((await store.add("floor", 1, 60_000)).count, 1)
      await store.add("floor", -1, 60_000)
      assert.equal((await store.add("floor", -1, 60_000)).count, 0)
    }
  )

  await t.test(
    "starts over when the window ends or the key is reset",
    async () => {
      await store.add("expiry", 1, 40)
      await store.add("expiry", 1, 40)
      await wait(60)
      assert.equal((await store.add("expiry", 1, 60_000)).count, 1)
      await store.reset("expiry")
      assert.equal((await store.add("expiry", 1, 60_000)).count, 1)
    }
  )

  await t.test("counts simultaneous attempts once each", async () => {
    const counters = await Promise.all(
      Array.from({ length: 50 }, () => store.add("burst", 1, 60_000))
    )
    assert.deepEqual(
      counters.map(({ count }) => count).sort((a, b) => a - b),
      Array.from({ length: 50 }, (_, index) => index + 1)
    )
  })
}
