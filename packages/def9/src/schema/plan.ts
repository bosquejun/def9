import type { ModelColumn, ModelTable, Table } from "./tables.ts"

export type Change =
  | { kind: "create_table"; table: ModelTable }
  | { kind: "add_column"; table: string; column: ModelColumn }
  | { kind: "rename_column"; table: string; from: string; to: string }
  | { kind: "drop_column"; table: string; column: string }

type Column = Table["columns"][number]

export type ColumnEdits = {
  renames: readonly { table: string; from: string; to: string }[]
  drops: readonly { table: string; column: string }[]
}

function checkStorable(table: string, { name, type }: ModelColumn) {
  if (type !== "other") return
  throw new Error(
    `${table}.${name} has a type Def9 can't create a column for. Use text, a number, a boolean, a date, or an object or array of JSON values in the model, or add the column in a migration you write yourself.`
  )
}

function checkAddable(
  table: string,
  column: ModelColumn,
  unused: readonly string[]
) {
  checkStorable(table, column)
  if (!column.primaryKey && (column.nullable || column.default !== undefined))
    return
  const rename = unused.length
    ? ` If you renamed a column, pass --rename ${table}.${unused[0]}=${column.name}.`
    : ""
  throw new Error(
    column.primaryKey
      ? `${table}.${column.name} is a new primary key, which needs a migration you write yourself.${rename}`
      : `${table}.${column.name} is required, but existing rows have no value for it. Give the field a fixed .default() or make it .nullable().${rename}`
  )
}

/**
 * Finds what to change so the tables fit the models. It never removes
 * anything unless told to, and returns notes about differences it leaves for
 * the author.
 */
export function planChanges(
  current: readonly Table[],
  wanted: readonly ModelTable[],
  { renames, drops }: ColumnEdits = { renames: [], drops: [] }
) {
  const changes: Change[] = []
  const notes: string[] = []
  const tables = new Map<string, Column[]>(
    current.map(({ name, columns }) => [name, [...columns]] as const)
  )
  const find = (table: string, column: string) => {
    if (!wanted.some(({ name }) => name === table)) {
      throw new Error(`No model in the app uses the table ${table}`)
    }
    const columns = tables.get(table) ?? []
    const index = columns.findIndex(({ name }) => name === column)
    if (index < 0) throw new Error(`There is no column ${table}.${column}`)
    return { columns, index }
  }
  const declares = (table: string, column: string) =>
    wanted.some(
      ({ name, columns }) =>
        name === table && columns.some(({ name }) => name === column)
    )

  for (const { table, from, to } of renames) {
    const { columns, index } = find(table, from)
    if (!declares(table, to)) {
      throw new Error(`The model for ${table} has no field ${to}`)
    }
    if (columns.some(({ name }) => name === to)) {
      throw new Error(`${table}.${to} already exists`)
    }
    if (declares(table, from)) {
      throw new Error(`The model for ${table} still uses ${from}`)
    }
    columns[index] = { ...columns[index], name: to }
    changes.push({ kind: "rename_column", table, from, to })
  }
  for (const { table, column } of drops) {
    const { columns, index } = find(table, column)
    if (declares(table, column)) {
      throw new Error(`The model for ${table} still uses ${column}`)
    }
    columns.splice(index, 1)
    changes.push({ kind: "drop_column", table, column })
  }

  for (const table of wanted) {
    const existing = tables.get(table.name)
    if (!existing) {
      for (const column of table.columns) checkStorable(table.name, column)
      changes.push({ kind: "create_table", table })
      continue
    }
    const unused = existing
      .map(({ name }) => name)
      .filter((name) => !declares(table.name, name))
    for (const column of table.columns) {
      const found = existing.find(({ name }) => name === column.name)
      if (!found) {
        checkAddable(table.name, column, unused)
        changes.push({ kind: "add_column", table: table.name, column })
        continue
      }
      notes.push(...mismatches(table.name, column, found))
    }
    for (const name of unused) {
      notes.push(
        `${table.name}.${name} isn't in the model, so it stays. Pass --drop ${table.name}.${name} to remove it and its data, or --rename ${table.name}.${name}=<new name> if you renamed it.`
      )
    }
  }
  return { changes, notes }
}

/** Differences SQLite can't change in place, so the author decides. */
function mismatches(table: string, column: ModelColumn, found: Column) {
  const label = `${table}.${column.name}`
  const notes: string[] = []
  if (column.type !== "other" && column.type !== found.type) {
    notes.push(
      `${label} is ${column.type} in the model and ${found.type} in the migrations. Changing a column's type needs a migration you write yourself.`
    )
  }
  if (column.primaryKey !== found.primaryKey) {
    notes.push(
      `${label} ${column.primaryKey ? "is" : "isn't"} the primary key in the model, unlike in the migrations. Changing the primary key needs a migration you write yourself.`
    )
  } else if (!column.primaryKey && column.nullable !== found.nullable) {
    notes.push(
      `${label} is ${column.nullable ? "nullable" : "required"} in the model and ${found.nullable ? "nullable" : "required"} in the migrations. Changing that needs a migration you write yourself.`
    )
  }
  return notes
}
