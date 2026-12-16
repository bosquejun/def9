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

/** Lists every table except SQLite's own, with its columns in order. */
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
  return [...tables.values()]
}
