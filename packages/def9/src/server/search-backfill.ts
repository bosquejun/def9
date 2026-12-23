import type { DatabaseConnection } from "../app/providers.ts"
import type { Module } from "../contract/module.ts"
import { searchColumn, searchTextOf } from "../data/search.ts"
import { registeredModels } from "./model.ts"

const batch = 500

/**
 * Fills the search copy of rows that don't have one, such as those stored
 * before their model declared `search`. A migration that sets searchText to
 * NULL makes the next start fill it again.
 */
export async function fillSearchText(
  modules: readonly Module[],
  getDatabase: (module: Module) => DatabaseConnection | undefined
) {
  for (const module of modules) {
    for (const { table, primaryKey, search } of registeredModels(module)) {
      if (!search) continue
      const database = getDatabase(module)
      if (!database?.findMany || !database.update) continue
      for (;;) {
        const rows = (await database.findMany(table, {
          select: [primaryKey.column, ...search],
          missing: searchColumn,
          limit: batch,
        })) as Record<string, unknown>[]
        for (const row of rows) {
          const id = row[primaryKey.column] as string | number
          const count = await database.update(
            table,
            [[primaryKey.column, id]],
            { [searchColumn]: searchTextOf(search, row) }
          )
          // Without this, a row that won't update would be read forever.
          if (!count)
            throw new Error(`Could not fill the search text of ${table}`)
        }
        if (rows.length < batch) break
      }
    }
  }
}
