// Helpers and types for writing app and module migrations.
export type { Migration, MigrationProvider } from "kysely/migration"
export { addEntityColumns, addTenantColumn } from "./data/migration-columns.ts"
