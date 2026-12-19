import { useModule, usePermission } from "@def9/admin-kit"
import { contract as auth, permissions } from "@def9/auth/contract"
import { useQuery } from "@tanstack/react-query"

/**
 * The roles a member can hold, from the auth module. Inside an organization,
 * its owner may list them. Someone who can't sees role IDs instead.
 */
export function useRoles() {
  const { q } = useModule(auth)
  const enabled = usePermission(auth, permissions.roles.manage, "current")
  const {
    data,
    error,
    isLoading: isPending,
  } = useQuery({ ...q.listRoleNames.queryOptions({}), enabled })
  const roles = data ?? []
  return {
    roles,
    isPending,
    error,
    nameOf: (id: string) => roles.find((role) => role.id === id)?.name ?? id,
  }
}
