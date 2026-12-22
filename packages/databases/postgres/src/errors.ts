import {
  ForeignKeyConflictError,
  UniqueConflictError,
} from "@def9/core/adapters"
import pg from "pg"
import { sql, type Kysely } from "kysely"

const { DatabaseError } = pg

const lockTimeoutCode = "55P03"
/** The database refused a transaction because of another one, or to end a deadlock. */
const conflictCodes: unknown[] = ["40001", "40P01", lockTimeoutCode]
/** A missing parent row, and a deletion refused by "restrict", which has its own code since Postgres 18. */
const foreignKeyCodes: unknown[] = ["23503", "23001"]

export const isConflict = (error: unknown) =>
  error instanceof DatabaseError && conflictCodes.includes(error.code)

export const isLockTimeout = (error: unknown) =>
  error instanceof DatabaseError && error.code === lockTimeoutCode

/** Finds the columns of the unique index that refused a write. */
async function conflictingColumns<Database>(
  db: Kysely<Database>,
  table: string,
  error: InstanceType<typeof DatabaseError>
) {
  // A conflict in another table, or on an expression, names no column of ours.
  if (error.table !== table) return []
  const { rows } = await sql<{ name: string | null }>`
    select a.attname as name
    from pg_catalog.pg_index i
    join pg_catalog.pg_class c on c.oid = i.indexrelid
    join pg_catalog.pg_namespace n on n.oid = c.relnamespace
    cross join lateral unnest(i.indkey::int2[]) with ordinality as k (attnum, position)
    left join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
    where c.relname = ${error.constraint} and n.nspname = ${error.schema}
      and k.position <= i.indnkeyatts
    order by k.position`.execute(db)
  const names = rows.flatMap(({ name }) => name ?? [])
  return names.length === rows.length ? names : []
}

/** Reports a refused value in the terms every adapter shares. */
export async function refusedWrite<Database>(
  db: Kysely<Database>,
  table: string,
  error: unknown
) {
  if (!(error instanceof DatabaseError)) return error
  if (error.code === "23505") {
    const columns = await conflictingColumns(db, table, error)
    return new UniqueConflictError(table, { cause: error, columns })
  }
  if (foreignKeyCodes.includes(error.code)) {
    return new ForeignKeyConflictError(table, { cause: error })
  }
  return error
}
