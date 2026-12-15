import assert from "node:assert/strict"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { openSqlite } from "@def9/sqlite"

import { baseline, baselineProvider } from "./support/migrations.ts"

type FixtureDatabase = {
  feedback__items: { title: string }
  kysely_migration: { name: string }
}

test("pendingMigrations() lists what hasn't run, without writing to the database", async () => {
  const store = openSqlite<FixtureDatabase>(":memory:")
  const tables = () =>
    store.db.introspection.getTables({ withInternalKyselyTables: true })
  try {
    const names = Object.keys(await baselineProvider.getMigrations())
    assert.deepEqual(await store.pendingMigrations(baselineProvider), names)
    assert.deepEqual(await tables(), [])
    await store.migrate(baselineProvider)
    assert.deepEqual(await store.pendingMigrations(baselineProvider), [])
    // Each ledger keeps its own history.
    assert.deepEqual(
      await store.pendingMigrations(baselineProvider, {
        migrationTableName: "other",
        migrationLockTableName: "other_lock",
      }),
      names
    )
  } finally {
    await store.close()
  }
})

test("preserves rows across a restart and records each successful migration once", async (t) => {
  const directory = await mkdtemp(join(tmpdir(), "def9-sqlite-test-"))
  t.after(() => rm(directory, { recursive: true, force: true }))
  const path = join(directory, "def9.sqlite")
  const first = openSqlite<FixtureDatabase>(path)
  try {
    await first.migrate(baselineProvider)
    await first.db
      .updateTable("feedback__items")
      .set({ title: "Persisted" })
      .execute()
  } finally {
    await first.close()
  }

  const second = openSqlite<FixtureDatabase>(path)
  try {
    await second.migrate(baselineProvider)
    const rows = await second.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map((row) => row.title),
      ["Persisted"]
    )
    const history = await second.db
      .selectFrom("kysely_migration")
      .select("name")
      .execute()
    assert.deepEqual(
      history.map((row) => row.name),
      ["0001_init"]
    )
    await assert.rejects(
      second.migrate({
        async getMigrations() {
          return {}
        },
      }),
      /previously executed migration 0001_init is missing/
    )
  } finally {
    await second.close()
  }
})

test("rolls back schema and migration history when a pending migration fails", async () => {
  const store = openSqlite<FixtureDatabase>(":memory:")
  try {
    await assert.rejects(
      store.migrate({
        async getMigrations() {
          return {
            "0001_init": baseline,
            "0002_fail": {
              async up(db) {
                await db.insertInto("nonexistent").values({ id: 1 }).execute()
              },
            },
          }
        },
      }),
      (error) =>
        error instanceof Error &&
        error.cause instanceof Error &&
        error.message === "Migration 0002_fail failed" &&
        /no such table/.test(error.cause?.message)
    )
    assert.deepEqual(
      await store.db.introspection.getTables({
        withInternalKyselyTables: true,
      }),
      []
    )
    await store.migrate(baselineProvider)
    const rows = await store.db
      .selectFrom("feedback__items")
      .selectAll()
      .execute()
    assert.deepEqual(
      rows.map(({ title }) => title),
      ["Submitted"]
    )
  } finally {
    await store.close()
  }
})
