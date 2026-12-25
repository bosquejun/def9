import assert from "node:assert/strict"
import type { TestContext } from "node:test"

import type { CacheStore } from "@def9/core/adapters"

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/** What every cache store must do, whichever adapter provides it. */
export async function testCacheStore(
  t: TestContext,
  open: () => Promise<CacheStore> | CacheStore
) {
  const store = await open()
  t.after(() => store.close?.())

  await t.test("returns text unchanged, or nothing", async () => {
    assert.equal((await store.get("missing")) ?? undefined, undefined)
    for (const text of ['{"value":{"n":1}}', "12", "null", "", "é 🎉 \n\"'"]) {
      await store.set("text", text, 60_000)
      assert.equal(await store.get("text"), text)
    }
  })

  await t.test("deletes one key and leaves the others", async () => {
    await store.set("first", "1", 60_000)
    await store.set("second", "2", 60_000)
    await store.delete("first")
    await store.delete("never-stored")
    assert.equal((await store.get("first")) ?? undefined, undefined)
    assert.equal(await store.get("second"), "2")
  })

  await t.test("forgets a value when its time is up", async () => {
    await store.set("expiry", "old", 100)
    await wait(200)
    assert.equal((await store.get("expiry")) ?? undefined, undefined)
  })

  await t.test("replaces the expiry along with the value", async () => {
    await store.set("replaced", "old", 100)
    await store.set("replaced", "new", 60_000)
    await wait(200)
    assert.equal(await store.get("replaced"), "new")
  })
}
