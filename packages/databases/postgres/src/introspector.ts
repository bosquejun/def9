import {
  sql,
  type DatabaseIntrospector,
  type DatabaseMetadataOptions,
  type Kysely,
  type TableMetadata,
} from "kysely"
import {
  DEFAULT_MIGRATION_LOCK_TABLE,
  DEFAULT_MIGRATION_TABLE,
} from "kysely/migration"

type Row = {
  table: string
  kind: string
  schema: string
  name: string
  type: string
  typeSchema: string
  required: boolean
  hasDefault: boolean
  automatic: boolean
  comment: string | null
}

const kyselyTables = [DEFAULT_MIGRATION_TABLE, DEFAULT_MIGRATION_LOCK_TABLE]

/**
 * Describes the current schema. Kysely's own introspector reads every schema
 * but the temporary one, so it mixes up apps that share a database, and fails
 * while another one changes its tables.
 */
export class CurrentSchemaIntrospector implements DatabaseIntrospector {
  readonly #db: Kysely<unknown>

  constructor(db: Kysely<unknown>) {
    this.#db = db
  }

  async getSchemas() {
    const { rows } = await sql<{ name: string }>`
      select nspname as name from pg_catalog.pg_namespace`.execute(this.#db)
    return rows
  }

  async getTables(options?: DatabaseMetadataOptions) {
    const { rows } = await sql<Row>`
      select c.relname as "table", c.relkind::text as "kind", n.nspname as "schema",
        a.attname as "name", y.typname as "type", yn.nspname as "typeSchema",
        a.attnotnull as "required", a.atthasdef as "hasDefault",
        a.attidentity <> '' or coalesce(pg_get_expr(d.adbin, d.adrelid) like 'nextval(%', false) as "automatic",
        col_description(c.oid, a.attnum) as "comment"
      from pg_catalog.pg_class c
      join pg_catalog.pg_namespace n on n.oid = c.relnamespace
      join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
      join pg_catalog.pg_type y on y.oid = a.atttypid
      join pg_catalog.pg_namespace yn on yn.oid = y.typnamespace
      left join pg_catalog.pg_attrdef d on d.adrelid = c.oid and d.adnum = a.attnum
      where c.relkind in ('r', 'v', 'p', 'f') and n.nspname = current_schema()
      order by c.relname collate "C", a.attnum`.execute(this.#db)
    const tables = new Map<string, TableMetadata>()
    for (const row of rows) {
      if (
        !options?.withInternalKyselyTables &&
        kyselyTables.includes(row.table)
      )
        continue
      const table: TableMetadata = tables.get(row.table) ?? {
        name: row.table,
        schema: row.schema,
        isView: row.kind === "v",
        isForeign: row.kind === "f",
        columns: [],
      }
      tables.set(row.table, table)
      table.columns.push({
        name: row.name,
        dataType: row.type,
        dataTypeSchema: row.typeSchema,
        isNullable: !row.required,
        hasDefaultValue: row.hasDefault,
        isAutoIncrementing: row.automatic,
        ...(row.comment !== null && { comment: row.comment }),
      })
    }
    return [...tables.values()]
  }
}
