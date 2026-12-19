import { useModule } from "@def9/admin-kit"
import { contract as auth } from "@def9/auth/contract"
import { useQuery } from "@tanstack/react-query"

/**
 * The roles a member can hold, from the auth module. Inside an organization,
 * its owner may list them. Someone who can't sees role IDs instead.
 */
export function useRoles() {
  const { q } = useModule(auth)
  const { data, error, isPending } = useQuery(q.listRoleNames.queryOptions({}))
  const roles = data ?? []
  return {
    roles,
    isPending,
    error,
    nameOf: (id: string) => roles.find((role) => role.id === id)?.name ?? id,
  }
}
