import type { DatabaseSync } from "node:sqlite"

import type { Table } from "@def9/core/adapters"
import { z } from "zod"

const columnSchema = z.object({
  table: z.string(),
  name: z.string(),
  type: z.string(),
  required: z.number(),
  key: z.number(),
})

/** SQLite's own rules for how a declared type is stored. */
function storageType(declared: string): Table["columns"][number]["type"] {
  const type = declared.toUpperCase()
  if (type.includes("INT")) return "integer"
  if (/CHAR|CLOB|TEXT/.test(type)) return "text"
  if (/REAL|FLOA|DOUB/.test(type)) return "real"
  return "other"
}

const indexSchema = z.object({
  table: z.string(),
  index: z.string(),
  unique: z.number(),
  partial: z.number(),
  origin: z.string(),
  column: z.string().nullable(),
})

/** Groups index columns by table. Indexes on expressions have no column name and are left out. */
function describeIndexes(database: DatabaseSync) {
  const rows = database
    .prepare(
      `select m.name as "table", i.name as "index", i."unique" as "unique", i.partial as partial, i.origin as origin, c.name as "column"
       from sqlite_master m join pragma_index_list(m.name) i join pragma_index_info(i.name) c
       where m.type = 'table' and i.origin <> 'pk'
       order by m.name, i.name, c.seqno`
    )
    .all()
  const indexes = new Map<
    string,
    Omit<NonNullable<Table["indexes"]>[number], "columns"> & {
      table: string
      columns: (string | null)[]
    }
  >()
  for (const { table, index, unique, partial, origin, column } of z
    .array(indexSchema)
    .parse(rows)) {
    const described = indexes.get(index) ?? {
      table,
      // Only an index made with CREATE INDEX can be dropped by name.
      ...(origin === "c" && { name: index }),
      unique: unique === 1,
      ...(partial === 1 && { partial: true }),
      columns: [],
    }
    indexes.set(index, described)
    described.columns.push(column)
  }
  return [...indexes.values()].flatMap(({ columns, ...index }) => {
    const names = columns.filter((name) => name !== null)
    return names.length === columns.length ? [{ ...index, columns: names }] : []
  })
}

const foreignKeySchema = z.object({
  table: z.string(),
  id: z.number(),
  target: z.string(),
  from: z.string(),
  to: z.string().nullable(),
  onDelete: z.enum([
    "RESTRICT",
    "CASCADE",
    "SET NULL",
    "SET DEFAULT",
    "NO ACTION",
  ]),
})
const deleteActions = {
  RESTRICT: "restrict",
  CASCADE: "cascade",
  "SET NULL": "setNull",
  "SET DEFAULT": "setDefault",
  "NO ACTION": "noAction",
} as const

/** Adds the foreign keys that use one column to the columns they start from. */
function describeForeignKeys(
  database: DatabaseSync,
  tables: ReadonlyMap<string, Table>
) {
  const rows = z.array(foreignKeySchema).parse(
    database
      .prepare(
        `select m.name as "table", k.id as id, k."table" as target, k."from" as "from", k."to" as "to", k.on_delete as "onDelete"
         from sqlite_master m join pragma_foreign_key_list(m.name) k
         where m.type = 'table'`
      )
      .all()
  )
  for (const { table, id, target, from, to, onDelete } of rows) {
    const parts = rows.filter((row) => row.table === table && row.id === id)
    const column = tables.get(table)?.columns.find(({ name }) => name === from)
    if (!column || parts.length > 1) continue
    // Without a column, a key refers to the other table's primary key.
    const key =
      to ?? tables.get(target)?.columns.find((other) => other.primaryKey)?.name
    if (!key) continue
    column.foreignKey = {
      table: target,
      column: key,
      onDelete: deleteActions[onDelete],
    }
  }
}

/** Lists every table except SQLite's own, with its columns in order, its keys and its indexes. */
export function describeTables(database: DatabaseSync): Table[] {
  const rows = database
    .prepare(
      `select m.name as "table", c.name as name, c.type as type, c."notnull" as required, c.pk as key
       from sqlite_master m join pragma_table_info(m.name) c
       where m.type = 'table' and m.name not like 'sqlite\\_%' escape '\\'
       order by m.name, c.cid`
    )
    .all()
  const tables = new Map<string, Table>()
  for (const { table, name, type, required, key } of z
    .array(columnSchema)
    .parse(rows)) {
    const described = tables.get(table) ?? { name: table, columns: [] }
    tables.set(table, described)
    described.columns.push({
      name,
      type: storageType(type),
      nullable: !required && !key,
      primaryKey: key > 0,
    })
  }
  describeForeignKeys(database, tables)
  for (const { table, ...index } of describeIndexes(database)) {
    const described = tables.get(table)
    if (described) (described.indexes ??= []).push(index)
  }
  return [...tables.values()]
}
