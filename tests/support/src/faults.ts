import { readdirSync, readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"

import { sql, type Kysely } from "kysely"

import { onServer, openTestDatabase, schemaOf, server } from "./database.ts"

/** Makes the database refuse a write, such as "insert on auth__users", until the returned function runs. */
export async function refuseWrites<Database>(
  db: Kysely<Database>,
  write: string
) {
  const run = (statement: string) => sql.raw(statement).execute(db)
  if (!server) {
    await run(
      `create trigger refuse before ${write} begin select raise(abort, 'refused'); end`
    )
    return async () => void (await run("drop trigger refuse"))
  }
  await run(
    `create function refuse() returns trigger language plpgsql as $$ begin raise exception 'refused'; end $$`
  )
  await run(
    `create trigger refuse before ${write} for each statement execute function refuse()`
  )
  return async () => void (await run("drop function refuse() cascade"))
}

/** Breaks the database of a folder while an app uses it, and returns a function that repairs it. */
export async function breakDatabase(directory: string) {
  if (server) {
    const role = schemaOf(directory)
    await onServer(
      server,
      `alter role ${role} nologin`,
      `select pg_terminate_backend(pid) from pg_stat_activity where usename = '${role}'`
    )
    return () => onServer(server!, `alter role ${role} login`)
  }
  const file = join(directory, "app.sqlite")
  const original = readFileSync(file)
  // Written in place, because the app keeps the file open.
  writeFileSync(file, Buffer.alloc(original.length, "x"))
  return async () => writeFileSync(file, original)
}

/** Everything the database of a folder stores, to search for secrets. */
export async function storedText(directory: string) {
  if (!server) {
    // The raw bytes, including writes not yet merged into the main file.
    return readdirSync(directory)
      .map((name) => readFileSync(join(directory, name), "latin1"))
      .join("\n")
  }
  const { db, describeTables, close } =
    await openTestDatabase<Record<string, unknown>>(directory)
  const tables: string[] = []
  for (const { name } of await describeTables()) {
    const { rows } = await sql`select * from ${sql.id(name)}`.execute(db)
    tables.push(`${name} ${JSON.stringify(rows)}`)
  }
  await close()
  return tables.join("\n")
}
