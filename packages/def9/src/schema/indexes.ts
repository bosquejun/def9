import type { ModelTable, Table } from "./tables.ts"

type Index = NonNullable<Table["indexes"]>[number]
type WantedIndex = NonNullable<ModelTable["indexes"]>[number]

export function indexLabel({ columns, unique, partial }: Omit<Index, "name">) {
  return `${partial ? "partial " : ""}${unique ? "unique " : ""}index on ${columns.join(", ")}`
}

const sameColumns = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((name, index) => name === b[index])

/** Whether an existing index does the work of one a model declares. */
function serves(index: Index, wanted: WantedIndex) {
  if (index.partial) return false
  if (wanted.unique) {
    return index.unique && sameColumns(index.columns, wanted.columns)
  }
  // An index also works for the columns it starts with.
  return sameColumns(
    index.columns.slice(0, wanted.columns.length),
    wanted.columns
  )
}

/** Names the indexes to create and the ones that no model asks for. */
export function compareIndexes(
  existing: readonly Index[],
  wanted: readonly WantedIndex[]
) {
  return {
    missing: wanted.filter(
      (index) => !existing.some((found) => serves(found, index))
    ),
    // A partial index can't be declared, so there is nothing to say about it.
    extra: existing.filter(
      (found) =>
        !found.partial &&
        !wanted.some(
          (index) => serves(found, index) && (index.unique || !found.unique)
        )
    ),
  }
}

/** Picks a readable index name that nothing in the database uses. */
export function indexName(
  table: string,
  { columns, unique }: WantedIndex,
  taken: Set<string>
) {
  const base = `${table}_${columns.join("_")}_${unique ? "unique" : "index"}`
  let name = base
  for (let count = 2; taken.has(name.toLowerCase()); count++) {
    name = `${base}_${count}`
  }
  taken.add(name.toLowerCase())
  return name
}
