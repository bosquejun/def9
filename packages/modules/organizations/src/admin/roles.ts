import { useModule } from "@def9/admin-kit"
import { contract as auth } from "@def9/auth/contract"
import { keepPreviousData, useQuery } from "@tanstack/react-query"

import { authAdminRole } from "../owner-role.ts"
import { useRules } from "./rules.ts"

/**
 * The roles the caller may give in the open organization, and the names of
 * the roles a screen shows, such as those members hold.
 */
export function useRoles(shown: readonly string[] = []) {
  const { q } = useModule(auth)
  const ids = [...new Set(shown)].sort()
  const { data, error, isLoading } = useQuery({
    ...q.listRoleChoices.queryOptions(ids.length ? { ids } : {}),
    // The IDs change with the list on screen, which shouldn't blank the names.
    placeholderData: keepPreviousData,
  })
  const ownerRoleId = useRules()?.ownerRoleId
  const known = (data ?? []).map((role) =>
    // Its own name, system_admin, reads as an admin of the whole app.
    role.id === authAdminRole && role.id === ownerRoleId
      ? { ...role, name: "Owner" }
      : role
  )
  const find = (id: string) => known.find((role) => role.id === id)
  return {
    /** Roles the caller may give to someone. */
    choices: known.filter(({ grantable }) => grantable),
    isPending: isLoading,
    error,
    /** A role that was deleted has no name, so its ID stands in. */
    nameOf: (id: string) => find(id)?.name ?? id,
    /** Whether the caller may change or remove someone holding the role. */
    canManage: (id: string) => {
      const role = find(id)
      // A deleted role grants nothing, so anyone managing members may act.
      return role ? role.grantable : !isLoading && !error
    },
  }
}

export type Roles = ReturnType<typeof useRoles>
