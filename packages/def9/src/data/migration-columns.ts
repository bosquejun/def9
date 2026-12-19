import type { CreateTableBuilder } from "kysely"

import { defaultTenantId } from "../app/tenant.ts"

/** Adds the standard Def9 entity columns to a Kysely table builder. */
export function addEntityColumns<Table extends string, Column extends string>(
  table: CreateTableBuilder<Table, Column>
) {
  return table
    .addColumn("id", "text", (column) => column.primaryKey().notNull())
    .addColumn("createdAt", "text", (column) => column.notNull())
    .addColumn("updatedAt", "text", (column) => column.notNull())
}

/**
 * Adds the tenantId column a model with `tenant: true` keeps. Existing rows
 * get the default tenant, which organizations reserves for explicit adoption.
 * Create its index too, as `<table>_tenantId_index`.
 */
export function addTenantColumn<Table extends string, Column extends string>(
  table: CreateTableBuilder<Table, Column>
) {
  return table.addColumn("tenantId", "text", (column) =>
    column.notNull().defaultTo(defaultTenantId)
  )
}
