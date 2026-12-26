import { useModule } from "@def9/admin-kit"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/** What the person may create, and the owners' role. Unset until it's known. */
export function useRules() {
  const { q } = useModule(contract)
  return useQuery(q.getOrganizationRules.queryOptions({})).data
}

/** The same, for a screen that can't show anything before it's known. */
export function useLoadedRules() {
  const { q } = useModule(contract)
  return useSuspenseQuery(q.getOrganizationRules.queryOptions({})).data
}
