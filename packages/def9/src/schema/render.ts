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
        column.primaryKey === (name === "id")
    )
  )
}

function addColumn(column: ModelColumn, existingRows: boolean) {
  const rules = [
    ...(column.primaryKey ? ["primaryKey()"] : []),
    ...(column.nullable ? [] : ["notNull()"]),
    ...(existingRows && !column.nullable && column.default !== undefined
      ? [`defaultTo(${JSON.stringify(column.default)})`]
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
  return `${imports} from "def9/migrations"

export default {
  async up(db) {
${statements.join("\n")}
  },
} satisfies Migration
`
}
