import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { defaultTenantId } from "@def9/core"
import { openTestDatabase, testDatabase } from "@def9/test-support"

import { addDemoFeedback } from "../src/demo.ts"

test("the seeder fills an empty database once and keeps edits", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "def9-seed-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  await addDemoFeedback(testDatabase({ directory }))
  const store = await openTestDatabase<{
    feedbacks: { title: string; tenantId: string }
  }>(directory)
  t.after(() => store.close())
  const rows = () =>
    store.db
      .selectFrom("feedbacks")
      .select(["title", "tenantId"])
      .orderBy("title")
      .execute()
  assert.deepEqual(
    (await rows()).map((row) => ({ ...row })),
    ["CSV export", "Dark mode"].map((title) => ({
      title,
      tenantId: defaultTenantId,
    }))
  )
  await store.db
    .updateTable("feedbacks")
    .set({ title: "Dark theme" })
    .where("title", "=", "Dark mode")
    .execute()
  await addDemoFeedback(testDatabase({ directory }))
  assert.deepEqual(
    (await rows()).map(({ title }) => title),
    ["CSV export", "Dark theme"]
  )
})
