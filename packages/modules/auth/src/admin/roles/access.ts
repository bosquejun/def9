import { useModule } from "@def9/admin-kit"
import { useSuspenseQueries } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import {
  authenticatedRole,
  isBuiltInRole,
  mayGrantPermission,
  ownerRole,
  publicRole,
  systemAdminRole,
} from "../../roles.ts"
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

const builtInOrder: readonly string[] = [
  systemAdminRole.id,
  authenticatedRole.id,
  publicRole.id,
  ownerRole.id,
]

/** The built-in roles first, then the rest by name. */
export function sortRoles<T extends RoleSummary>(roles: readonly T[]) {
  return [...roles].sort((a, b) => {
    const [first, second] = [a, b].map(({ id }) =>
      isBuiltInRole(id) ? builtInOrder.indexOf(id) : builtInOrder.length
    )
    return first - second || a.name.localeCompare(b.name)
  })
}

/** Who has a role that nobody is given one by one, or undefined for any other. */
export function everyoneIn(roleId: string) {
  if (roleId === publicRole.id) return "Everyone"
  if (roleId === authenticatedRole.id) return "Everyone signed in"
  if (roleId === ownerRole.id) return "Held in organizations"
  return undefined
}

/**
 * The permissions a role can use. Owners have access to their organization
 * only, and the roles everyone has never manage access. What a role grants
 * already stays listed, so it can be taken away.
 */
export function permissionsFor(
  roleId: string,
  installed: readonly PermissionInfo[],
  granted: Iterable<string> = []
) {
  const kept = new Set(granted)
  return roleId === ownerRole.id
    ? installed.filter(({ scope }) => scope !== "app")
    : installed.filter(
        (permission) =>
          mayGrantPermission(roleId, permission) || kept.has(permission.name)
      )
}

/**
 * Why the viewer can't change a role in the open organization, if so. Outside
 * one, whoever manages roles may change any.
 */
export function fixedReason(
  roleId: string,
  granted: Iterable<string>,
  installed: readonly PermissionInfo[],
  tenant: string | null
) {
  if (tenant === null) return undefined
  if (isBuiltInRole(roleId)) {
    return "This role is the same in every organization, so it can\u2019t be changed here."
  }
  const missing = new Set(
    installed
      .filter(({ grantable }) => grantable === false)
      .map(({ name }) => name)
  )
  return [...granted].some((name) => missing.has(name))
    ? "This role grants permissions you don\u2019t have, so you can\u2019t change it."
    : undefined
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
