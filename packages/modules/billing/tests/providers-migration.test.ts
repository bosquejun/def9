import assert from "node:assert/strict"
import { test } from "node:test"

import { databaseDrift } from "@def9/core/server"
import { testDatabase, testDb } from "@def9/test-support"

import migrations from "../dist/server/migrations.js"
import { startBilling } from "./support/app.ts"

type Row = Record<string, unknown>
type Tables = Record<string, Row>

const tables = ["customers", "subscriptions", "invoices", "events", "state"]

/** Every billing row, in the same order each time. */
async function readRows(directory: string) {
  const connection = await testDatabase({ directory }).open()
  try {
    const db = testDb<Tables>(connection)
    const rows: Record<string, Row[]> = {}
    for (const table of tables) {
      rows[table] = await db
        .selectFrom(`billing__${table}`)
        .selectAll()
        .orderBy("id")
        .execute()
    }
    return rows
  } finally {
    await connection.close()
  }
}

/** A row as version 0.1.7 stored it, when Stripe was the only provider. */
function toOld(table: string, { provider: _, ...row }: Row): Row {
  if (table === "state") {
    const [, mode, name] = String(row.id).split(".")
    return { ...row, id: `${name}.${mode}` }
  }
  if (!("providerCustomerId" in row)) return row
  const { providerCustomerId, ...rest } = row
  return { ...rest, stripeCustomerId: providerCustomerId }
}

/** Puts the tables back as version 0.1.7 made them, with the same rows. */
async function rewind(directory: string, rows: Record<string, Row[]>) {
  const connection = await testDatabase({ directory }).open()
  try {
    const db = testDb<Tables>(connection)
    for (const table of [...tables].reverse()) {
      await db.schema.dropTable(`billing__${table}`).execute()
    }
    for (const name of ["0001_init", "0002_search"] as const) {
      await migrations[name].up(db as never)
    }
    for (const table of tables) {
      for (const row of rows[table]) {
        await db
          .insertInto(`billing__${table}`)
          .values(toOld(table, row))
          .execute()
      }
    }
    await db
      .deleteFrom("def9_module_billing_migrations")
      .where("name", "=", "0003_providers")
      .execute()
  } finally {
    await connection.close()
  }
}

test("what version 0.1.7 stored is still there after the upgrade", async (t) => {
  const app = await startBilling(t)
  const { stripe, directory } = app
  const ada = await app.signUp("Ada")
  const bob = await app.signUp("Bob")
  await app.subscribe({ as: ada })
  // Makes the settings of Stripe's portal, which are stored too.
  await app.post("/billing/portal", { page: "home" }, { as: ada })
  await app.checkout({ as: bob })
  await app.app.close()

  const before = await readRows(directory)
  assert.equal(before.customers.length, 2)
  assert.equal(before.subscriptions.length, 1)
  assert.equal(before.invoices.length, 1)
  assert.ok(before.events.length > 0)
  assert.ok(before.state.length > 0)
  await rewind(directory, before)

  const upgraded = await startBilling(t, { stripe, directory })
  assert.deepEqual(await databaseDrift(upgraded.config), [])
  assert.equal((await upgraded.account({ as: ada })).plan.id, "pro")
  assert.equal((await upgraded.account({ as: bob })).plan.id, "free")
  await upgraded.app.close()
  assert.deepEqual(await readRows(directory), before)
})
