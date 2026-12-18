import { useModule } from "@def9/admin-kit"
import { useSuspenseQueries } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import { systemAdminRole } from "../../roles.ts"
import { groupPermissions, humanize, type PermissionInfo } from "./grouping.ts"

export type RoleSummary = { id: string; name: string; createdAt: string | Date }

/** What each role grants, by role ID, loaded together. */
export function useRoleGrants(roles: readonly RoleSummary[]) {
  const { q } = useModule(contract)
  return useSuspenseQueries({
    queries: roles.map(({ id }) => q.getRolePermissions.queryOptions({ id })),
    combine: (results) =>
      new Map(results.map(({ data }) => [data.id, new Set(data.permissions)])),
  })
}

/** The built-in role first, then the rest by name. */
export function sortRoles<T extends RoleSummary>(roles: readonly T[]) {
  return [...roles].sort((a, b) => {
    if (a.id === systemAdminRole.id) return -1
    if (b.id === systemAdminRole.id) return 1
    return a.name.localeCompare(b.name)
  })
}

/** The modules a role reaches, such as "Admin, Auth". */
export function modulesReached(granted: ReadonlySet<string>) {
  const modules = new Set(
    [...granted].map((name) => name.slice(0, name.indexOf(":")))
  )
  return [...modules].sort().map(humanize)
}

/**
 * Installed permissions by module, plus any a role still grants that no
 * installed module declares, under "Not installed".
 */
export function permissionRows(
  installed: readonly PermissionInfo[],
  grants: ReadonlyMap<string, ReadonlySet<string>>
) {
  const known = new Set(installed.map(({ name }) => name))
  const orphans = new Set<string>()
  for (const granted of grants.values()) {
    for (const name of granted) if (!known.has(name)) orphans.add(name)
  }
  const modules = groupPermissions(installed).map(({ module, sets }) => ({
    label: humanize(module),
    rows: sets.flatMap(({ resource, permissions }) =>
      permissions.map((permission) => ({ resource, permission }))
    ),
  }))
  if (orphans.size) {
    modules.push({
      label: "Not installed",
      rows: [...orphans].sort().map((name) => ({
        resource: "",
        permission: { name, description: "" },
      })),
    })
  }
  return modules
}
