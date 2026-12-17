import { foreignKeyLabel } from "./drift.ts"
import { compareIndexes, indexLabel, indexName } from "./indexes.ts"
import type { ModelColumn, ModelTable, Table } from "./tables.ts"

export type Change =
  | { kind: "create_table"; table: ModelTable }
  | { kind: "add_column"; table: string; column: ModelColumn }
  | { kind: "rename_column"; table: string; from: string; to: string }
  | { kind: "drop_column"; table: string; column: string }
  | {
      kind: "create_index"
      name: string
      table: string
      columns: readonly string[]
      unique: boolean
    }
  | { kind: "drop_index"; name: string }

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
  if (column.foreignKey && !column.nullable && !column.primaryKey) {
    throw new Error(
      `${table}.${column.name} is a required foreign key, but existing rows have nothing to refer to. Make the field .nullable(), or write the migration yourself.`
    )
  }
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

/** Orders tables so each comes after the ones its foreign keys refer to. */
function referencedFirst(tables: readonly ModelTable[]) {
  const ordered = new Set<ModelTable>()
  const visiting = new Set<ModelTable>()
  function visit(table: ModelTable) {
    // Tables that refer to each other have no such order, and any will do.
    if (visiting.has(table)) return
    visiting.add(table)
    for (const { foreignKey } of table.columns) {
      const target = tables.find(({ name }) => name === foreignKey?.table)
      if (target) visit(target)
    }
    ordered.add(table)
  }
  tables.forEach(visit)
  return [...ordered]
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
  const indexes = new Map(
    current.map((table) => [table.name, [...(table.indexes ?? [])]] as const)
  )
  const indexNames = new Set(
    [...indexes.values()]
      .flat()
      .flatMap(({ name }) => (name ? [name.toLowerCase()] : []))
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
    // The database renames the column wherever keys and indexes use it.
    indexes.set(
      table,
      (indexes.get(table) ?? []).map((index) => ({
        ...index,
        columns: index.columns.map((name) => (name === from ? to : name)),
      }))
    )
    for (const others of tables.values()) {
      others.forEach((column, position) => {
        const { foreignKey } = column
        if (foreignKey?.table !== table || foreignKey.column !== from) return
        others[position] = {
          ...column,
          foreignKey: { ...foreignKey, column: to },
        }
      })
    }
    changes.push({ kind: "rename_column", table, from, to })
  }
  for (const { table, column } of drops) {
    const { columns, index } = find(table, column)
    if (declares(table, column)) {
      throw new Error(`The model for ${table} still uses ${column}`)
    }
    const uses = (index: { columns: string[] }) =>
      index.columns.includes(column)
    for (const index of (indexes.get(table) ?? []).filter(uses)) {
      if (!index.name) {
        throw new Error(
          `${table}.${column} is part of a unique constraint inside the table. Dropping it needs a migration you write yourself.`
        )
      }
      changes.push({ kind: "drop_index", name: index.name })
      indexNames.delete(index.name.toLowerCase())
    }
    indexes.set(
      table,
      (indexes.get(table) ?? []).filter((index) => !uses(index))
    )
    columns.splice(index, 1)
    changes.push({ kind: "drop_column", table, column })
  }

  function planIndexes(table: ModelTable, exists: boolean) {
    const { missing, extra } = compareIndexes(
      indexes.get(table.name) ?? [],
      table.indexes
    )
    for (const index of missing) {
      const name = indexName(table.name, index, indexNames)
      changes.push({ kind: "create_index", name, table: table.name, ...index })
      if (exists && index.unique) {
        notes.push(
          `The migration fails if rows of ${table.name} already repeat a value of ${index.columns.join(", ")}. Fix those rows first.`
        )
      }
    }
    for (const index of extra) {
      notes.push(
        `${table.name} has a${index.unique ? "" : "n"} ${indexLabel(index)} that the model doesn't declare, so it stays. Declare it, or drop it in a migration you write yourself.`
      )
    }
  }

  for (const table of referencedFirst(wanted)) {
    const existing = tables.get(table.name)
    if (!existing) {
      for (const column of table.columns) checkStorable(table.name, column)
      changes.push({ kind: "create_table", table })
      planIndexes(table, false)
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
    planIndexes(table, true)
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
  const foreignKey = foreignKeyLabel(column.foreignKey)
  // Without an action, a database refuses the deletion as "restrict" does.
  const actual = foreignKeyLabel(
    found.foreignKey?.onDelete === "noAction" &&
      column.foreignKey?.onDelete === "restrict"
      ? { ...found.foreignKey, onDelete: "restrict" }
      : found.foreignKey
  )
  if (foreignKey !== actual) {
    notes.push(
      `${label} is ${foreignKey} in the model and ${actual} in the migrations. Changing that needs a migration you write yourself.`
    )
  }
  return notes
}
