import { useModule } from "@def9/admin-kit"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/** Whether the app still needs its first system admin. */
export function useNeedsSetup({ otherwise }: { otherwise: boolean }) {
  const { q } = useModule(contract)
  const { queryFn, queryKey, ...options } = q.getSetup.queryOptions()
  const { data } = useSuspenseQuery({
    ...options,
    queryKey,
    // The forms work without knowing, so a failure must not take them away.
    queryFn: (context) => queryFn(context).catch(() => ({ needed: otherwise })),
  })
  return data.needed
}
