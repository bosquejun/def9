import {
  AlterColumnNode,
  ColumnDefinitionNode,
  DataTypeNode,
  OperationNodeTransformer,
  PrimitiveValueListNode,
  RawNode,
  ValueNode,
  type KyselyPlugin,
  type OperationNode,
} from "kysely"

/**
 * Column types that hold what SQLite's do. Postgres's own `integer` and `real`
 * have half the size, and its text sorts by the server's language unless told
 * to compare characters.
 */
const columnTypes: Partial<Record<string, string>> = {
  integer: "bigint",
  real: "double precision",
  text: 'text collate "C"',
}

function columnType(type: OperationNode) {
  const name = DataTypeNode.is(type) && columnTypes[String(type.dataType)]
  return name ? RawNode.createWithSql(name) : type
}

/** Postgres text can't hold a NUL character, so it becomes U+FFFD, as broken Unicode does. */
const storable = (value: unknown) =>
  typeof value === "string" ? value.replaceAll("\0", "\uFFFD") : value

class PostgresTransformer extends OperationNodeTransformer {
  protected override transformColumnDefinition(
    ...args: Parameters<OperationNodeTransformer["transformColumnDefinition"]>
  ): ColumnDefinitionNode {
    const node = super.transformColumnDefinition(...args)
    return {
      ...node,
      dataType: columnType(node.dataType) as ColumnDefinitionNode["dataType"],
    }
  }
  protected override transformAlterColumn(
    ...args: Parameters<OperationNodeTransformer["transformAlterColumn"]>
  ): AlterColumnNode {
    const node = super.transformAlterColumn(...args)
    return node.dataType
      ? {
          ...node,
          dataType: columnType(node.dataType) as AlterColumnNode["dataType"],
        }
      : node
  }
  protected override transformValue(node: ValueNode): ValueNode {
    return { ...node, value: storable(node.value) }
  }
  protected override transformPrimitiveValueList(
    node: PrimitiveValueListNode
  ): PrimitiveValueListNode {
    return { ...node, values: node.values.map(storable) }
  }
}

/** Makes queries and migrations written for SQLite store the same in Postgres. */
export function sameAsSqlite(): KyselyPlugin {
  const transformer = new PostgresTransformer()
  return {
    transformQuery: ({ node, queryId }) =>
      transformer.transformNode(node, queryId),
    transformResult: async ({ result }) => result,
  }
}
