import type { CreateTableBuilder } from "kysely"

/** Adds the standard Def9 entity columns to a Kysely table builder. */
export function addEntityColumns<Table extends string, Column extends string>(
  table: CreateTableBuilder<Table, Column>
) {
  return table
    .addColumn("id", "text", (column) => column.primaryKey().notNull())
    .addColumn("createdAt", "text", (column) => column.notNull())
    .addColumn("updatedAt", "text", (column) => column.notNull())
}
