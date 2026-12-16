import type { DatabaseSync } from "node:sqlite"

import type { Table } from "def9/adapters"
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
  column: z.string().nullable(),
})

/** Groups index columns by table. Indexes on expressions have no column name and are left out. */
function describeIndexes(database: DatabaseSync) {
  const rows = database
    .prepare(
      `select m.name as "table", i.name as "index", i."unique" as "unique", c.name as "column"
       from sqlite_master m join pragma_index_list(m.name) i join pragma_index_info(i.name) c
       where m.type = 'table' and i.origin <> 'pk'
       order by m.name, i.name, c.seqno`
    )
    .all()
  const indexes = new Map<
    string,
    { table: string; unique: boolean; columns: (string | null)[] }
  >()
  for (const { table, index, unique, column } of z
    .array(indexSchema)
    .parse(rows)) {
    const described = indexes.get(index) ?? {
      table,
      unique: unique === 1,
      columns: [],
    }
    indexes.set(index, described)
    described.columns.push(column)
  }
  return [...indexes.values()].flatMap(({ table, unique, columns }) => {
    const names = columns.filter((name) => name !== null)
    return names.length === columns.length
      ? [{ table, unique, columns: names }]
      : []
  })
}

/** Lists every table except SQLite's own, with its columns in order and its indexes. */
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
  for (const { table, ...index } of describeIndexes(database)) {
    const described = tables.get(table)
    if (described) (described.indexes ??= []).push(index)
  }
  return [...tables.values()]
}
