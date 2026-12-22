import type { Change } from "./plan.ts"
import type { ModelColumn } from "./tables.ts"

const entityColumns = ["id", "createdAt", "updatedAt"]

function hasEntityColumns(columns: readonly ModelColumn[]) {
  return entityColumns.every((name) =>
    columns.some(
      (column) =>
        column.name === name &&
        column.type === "text" &&
        !column.nullable &&
        !column.foreignKey &&
        column.primaryKey === (name === "id")
    )
  )
}

const onDeleteActions = {
  restrict: "restrict",
  cascade: "cascade",
  setNull: "set null",
  setDefault: "set default",
  noAction: "no action",
} as const

function addColumn(column: ModelColumn, existingRows: boolean) {
  const rules = [
    ...(column.primaryKey ? ["primaryKey()"] : []),
    ...(column.nullable ? [] : ["notNull()"]),
    ...(existingRows && !column.nullable && column.default !== undefined
      ? [`defaultTo(${JSON.stringify(column.default)})`]
      : []),
    ...(column.foreignKey
      ? [
          `references(${JSON.stringify(`${column.foreignKey.table}.${column.foreignKey.column}`)})`,
          `onDelete("${onDeleteActions[column.foreignKey.onDelete]}")`,
        ]
      : []),
  ]
  const build = rules.length ? `, (column) => column.${rules.join(".")}` : ""
  return `.addColumn(${JSON.stringify(column.name)}, "${column.type}"${build})`
}

function statement(change: Change): string[] {
  if (change.kind === "create_table") {
    const { name, columns } = change.table
    const standard = hasEntityColumns(columns)
    return [
      `.createTable(${JSON.stringify(name)})`,
      ...(standard ? [".$call(addEntityColumns)"] : []),
      ...columns
        .filter(({ name }) => !standard || !entityColumns.includes(name))
        .map((column) => addColumn(column, false)),
    ]
  }
  if (change.kind === "create_index") {
    const { name, table, columns, unique } = change
    return [
      `.createIndex(${JSON.stringify(name)})`,
      `.on(${JSON.stringify(table)})`,
      `.columns(${JSON.stringify(columns)})`,
      ...(unique ? [".unique()"] : []),
    ]
  }
  if (change.kind === "drop_index") {
    return [`.dropIndex(${JSON.stringify(change.name)})`]
  }
  const alter = `.alterTable(${JSON.stringify(change.table)})`
  if (change.kind === "add_column") {
    return [alter, addColumn(change.column, true)]
  }
  if (change.kind === "rename_column") {
    return [
      alter,
      `.renameColumn(${JSON.stringify(change.from)}, ${JSON.stringify(change.to)})`,
    ]
  }
  return [alter, `.dropColumn(${JSON.stringify(change.column)})`]
}

/** Writes the source of a migration that makes the changes in order. */
export function renderMigration(changes: readonly Change[]) {
  const statements = changes.map((change) =>
    [
      "    await db.schema",
      ...[...statement(change), ".execute()"].map((line) => `      ${line}`),
    ].join("\n")
  )
  const usesHelper = statements.some((text) =>
    text.includes("$call(addEntityColumns)")
  )
  const imports = usesHelper
    ? "import { addEntityColumns, type Migration }"
    : "import type { Migration }"
  return `${imports} from "@def9/core/migrations"

export default {
  async up(db) {
${statements.join("\n")}
  },
} satisfies Migration
`
}
