import { indexLabel } from "./indexes.ts"
import type { Table } from "./tables.ts"

type ForeignKey = Table["columns"][number]["foreignKey"]

export function foreignKeyLabel(key: ForeignKey) {
  return key
    ? `a foreign key to ${key.table}.${key.column} (${key.onDelete})`
    : "not a foreign key"
}

function columnDrift(
  label: string,
  actual: Table["columns"][number],
  expected: Table["columns"][number]
) {
  const differences: string[] = []
  const compare = (is: string, should: string) => {
    if (is === should) return
    differences.push(`${label} is ${is}, but the migrations make it ${should}`)
  }
  const key = (column: typeof actual) =>
    column.primaryKey ? "a primary key" : "not a primary key"
  compare(actual.type, expected.type)
  compare(key(actual), key(expected))
  if (actual.primaryKey === expected.primaryKey) {
    const required = (column: typeof actual) =>
      column.nullable ? "nullable" : "required"
    compare(required(actual), required(expected))
  }
  compare(
    foreignKeyLabel(actual.foreignKey),
    foreignKeyLabel(expected.foreignKey)
  )
  return differences
}

/**
 * Describes how a database differs from what its migrations make. Tables that
 * no migration makes are left out, because other tools may own them.
 */
export function compareTables(
  actual: readonly Table[],
  expected: readonly Table[]
) {
  return expected.flatMap((table) => {
    const found = actual.find(({ name }) => name === table.name)
    if (!found) return [`The table ${table.name} is missing`]
    const differences: string[] = []
    for (const column of table.columns) {
      const label = `${table.name}.${column.name}`
      const match = found.columns.find(({ name }) => name === column.name)
      if (match) differences.push(...columnDrift(label, match, column))
      else differences.push(`The column ${label} is missing`)
    }
    for (const { name } of found.columns) {
      if (table.columns.some((column) => column.name === name)) continue
      differences.push(`No migration adds the column ${table.name}.${name}`)
    }
    const actualIndexes = new Set((found.indexes ?? []).map(indexLabel))
    const expectedIndexes = new Set((table.indexes ?? []).map(indexLabel))
    for (const index of expectedIndexes) {
      if (!actualIndexes.has(index))
        differences.push(`${table.name} is missing its ${index}`)
    }
    for (const index of actualIndexes) {
      if (!expectedIndexes.has(index))
        differences.push(`No migration adds the ${index} of ${table.name}`)
    }
    return differences
  })
}
