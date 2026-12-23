import { randomUUID } from "node:crypto"
import type { TestContext } from "node:test"

import { postgres, postgresDb } from "@def9/postgres"
import { sql } from "kysely"

/** A Postgres server to test on. The tests that need one are skipped without it. */
const server = process.env.TEST_POSTGRES_URL ?? ""
export const onServer = {
  skip: server ? false : "Set TEST_POSTGRES_URL to a Postgres server",
}

/** Makes an empty schema and returns the address that uses it. */
export async function newSchema(t: TestContext) {
  const schema = `test_${randomUUID().replaceAll("-", "").slice(0, 20)}`
  const connection = await postgres({ url: server }).open()
  const db = postgresDb(connection)
  await sql`create schema ${sql.id(schema)}`.execute(db)
  t.after(async () => {
    await sql`drop schema ${sql.id(schema)} cascade`.execute(db)
    await connection.close()
  })
  const url = new URL(server)
  url.searchParams.set("options", `-csearch_path=${schema}`)
  return url.href
}

/** Opens the adapter, with every operation the tests use. */
export async function openAt(t: TestContext, url: string) {
  const connection = await postgres({ url }).open()
  t.after(() => connection.close())
  return operations(connection)
}

export function operations(
  connection: Awaited<ReturnType<ReturnType<typeof postgres>["open"]>>
) {
  const { insert, update, findMany, transaction, migrate, pendingMigrations } =
    connection
  if (
    !insert ||
    !update ||
    !findMany ||
    !transaction ||
    !migrate ||
    !pendingMigrations
  )
    throw new Error("The adapter leaves out an operation")
  return {
    db: postgresDb<Record<string, Record<string, unknown>>>(connection),
    insert,
    update,
    findMany,
    transaction,
    migrate,
    pendingMigrations,
  }
}

/** A promise to settle from outside. */
export function signal() {
  let resolve!: () => void
  const promise = new Promise<void>((done) => (resolve = done))
  return { promise, resolve }
}
