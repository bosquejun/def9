import type { Table } from "@def9/core/adapters"
import { sql, type Kysely } from "kysely"
import { z } from "zod"

/** The schema that unqualified names belong to. */
const ownSchema = sql`(select oid from pg_catalog.pg_namespace where nspname = current_schema())`

const columnSchema = z.object({
  table: z.string(),
  name: z.string(),
  type: z.string(),
  required: z.boolean(),
  key: z.boolean(),
})

const storageTypes: Partial<Record<string, Table["columns"][number]["type"]>> =
  {
    int2: "integer",
    int4: "integer",
    int8: "integer",
    float4: "real",
    float8: "real",
    text: "text",
    varchar: "text",
    bpchar: "text",
  }

const indexSchema = z.object({
  table: z.string(),
  index: z.string(),
  unique: z.boolean(),
  partial: z.boolean(),
  constraint: z.boolean(),
  columns: z.array(z.string().nullable()),
})

/** Reads indexes other than primary keys. Ones on expressions are left out. */
async function describeIndexes<Database>(db: Kysely<Database>) {
  const { rows } = await sql`
    select t.relname as "table", c.relname as "index", i.indisunique as "unique",
      i.indpred is not null as "partial",
      exists (select 1 from pg_catalog.pg_constraint k where k.conindid = i.indexrelid and k.contype = 'u') as "constraint",
      array(
        select a.attname::text
        from unnest(i.indkey::int2[]) with ordinality as k (attnum, position)
        left join pg_catalog.pg_attribute a on a.attrelid = i.indrelid and a.attnum = k.attnum
        where k.position <= i.indnkeyatts
        order by k.position
      ) as "columns"
    from pg_catalog.pg_index i
    join pg_catalog.pg_class c on c.oid = i.indexrelid
    join pg_catalog.pg_class t on t.oid = i.indrelid
    where t.relnamespace = ${ownSchema} and not i.indisprimary
    order by t.relname collate "C", c.relname collate "C"`.execute(db)
  return z
    .array(indexSchema)
    .parse(rows)
    .flatMap(({ index, columns, partial, constraint, ...described }) => {
      const names = columns.filter((name) => name !== null)
      if (names.length < columns.length) return []
      return [
        {
          ...described,
          // A constraint's index can't be dropped by name.
          ...(!constraint && { name: index }),
          ...(partial && { partial }),
          columns: names,
        },
      ]
    })
}

const foreignKeySchema = z.object({
  table: z.string(),
  from: z.string(),
  target: z.string(),
  to: z.string(),
  onDelete: z.enum(["a", "r", "c", "n", "d"]),
})
const deleteActions = {
  a: "noAction",
  r: "restrict",
  c: "cascade",
  n: "setNull",
  d: "setDefault",
} as const

/** Reads the foreign keys that use one column. */
async function describeForeignKeys<Database>(db: Kysely<Database>) {
  const { rows } = await sql`
    select t.relname as "table", a.attname as "from", r.relname as "target",
      b.attname as "to", k.confdeltype::text as "onDelete"
    from pg_catalog.pg_constraint k
    join pg_catalog.pg_class t on t.oid = k.conrelid
    join pg_catalog.pg_class r on r.oid = k.confrelid
    join pg_catalog.pg_attribute a on a.attrelid = k.conrelid and a.attnum = k.conkey[1]
    join pg_catalog.pg_attribute b on b.attrelid = k.confrelid and b.attnum = k.confkey[1]
    where k.contype = 'f' and cardinality(k.conkey) = 1 and t.relnamespace = ${ownSchema}`.execute(
    db
  )
  return z.array(foreignKeySchema).parse(rows)
}

async function readColumns<Database>(db: Kysely<Database>) {
  const { rows } = await sql`
    select c.relname as "table", a.attname as "name", y.typname as "type",
      a.attnotnull as "required", coalesce(a.attnum = any (i.indkey), false) as "key"
    from pg_catalog.pg_class c
    join pg_catalog.pg_attribute a on a.attrelid = c.oid and a.attnum > 0 and not a.attisdropped
    join pg_catalog.pg_type y on y.oid = a.atttypid
    left join pg_catalog.pg_index i on i.indrelid = c.oid and i.indisprimary
    where c.relkind in ('r', 'p') and c.relnamespace = ${ownSchema}
    order by c.relname collate "C", a.attnum`.execute(db)
  return z.array(columnSchema).parse(rows)
}

/** Lists the tables of the current schema, with their columns in order, keys and indexes. */
export async function describeTables<Database>(
  db: Kysely<Database>
): Promise<Table[]> {
  const columns = await readColumns(db)
  const foreignKeys = await describeForeignKeys(db)
  const indexes = await describeIndexes(db)
  const tables = new Map<string, Table>()
  for (const { table, name, type, required, key } of columns) {
    const described = tables.get(table) ?? { name: table, columns: [] }
    tables.set(table, described)
    const reference = foreignKeys.find(
      (other) => other.table === table && other.from === name
    )
    described.columns.push({
      name,
      type: storageTypes[type] ?? "other",
      nullable: !required,
      primaryKey: key,
      ...(reference && {
        foreignKey: {
          table: reference.target,
          column: reference.to,
          onDelete: deleteActions[reference.onDelete],
        },
      }),
    })
  }
  for (const { table, ...index } of indexes) {
    const described = tables.get(table)
    if (described) (described.indexes ??= []).push(index)
  }
  return [...tables.values()]
}

/** Remembers which columns can be null, until `forget()` after a migration. */
export function createNullableColumns() {
  let required: Promise<ReadonlySet<string>> | undefined
  const label = (table: string, column: string) =>
    JSON.stringify([table, column])
  return {
    forget: () => (required = undefined),
    async nullable<Database>(db: Kysely<Database>, table: string) {
      required ??= readColumns(db).then(
        (columns) =>
          new Set(
            columns
              .filter((column) => column.required)
              .map((column) => label(column.table, column.name))
          )
      )
      const reading = required
      try {
        const names = await reading
        return (column: string) => !names.has(label(table, column))
      } catch (error) {
        if (required === reading) required = undefined
        throw error
      }
    },
  }
}
