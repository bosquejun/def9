import type { DatabaseConnection } from "../app/providers.ts"
import type { Module } from "../contract/module.ts"
import { registeredModels, tenantColumn } from "./model.ts"

/**
 * Whether any installed module keeps a row in the tenant. It answers only
 * that, so no module reads what another one stores.
 */
export async function tenantHasData(
  tenant: string,
  modules: readonly Module[],
  getDatabase: (module: Module) => DatabaseConnection | undefined
) {
  for (const module of modules) {
    for (const model of registeredModels(module)) {
      if (!model.tenant) continue
      const rows = (await getDatabase(module)?.findMany?.(model.table, {
        select: [model.primaryKey.column],
        where: [[tenantColumn, tenant]],
        limit: 1,
      })) as readonly unknown[] | undefined
      if (rows?.length) return true
    }
  }
  return false
}
