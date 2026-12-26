import { useModule } from "@def9/admin-kit"
import { queryOptions, useSuspenseQueries } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/** What the sign-in screen can offer besides its form. Usually it's nothing. */
export function useWaysIn() {
  const { q } = useModule(contract)
  const { queryFn: listProviders, ...providers } =
    q.listSignInProviders.queryOptions()
  const { queryFn: getSignUp, ...signUp } = q.getSignUp.queryOptions()
  const staleTime = Number.POSITIVE_INFINITY
  // The form works without them, so a failure must not take it away.
  const [found, status] = useSuspenseQueries({
    queries: [
      queryOptions({
        ...providers,
        staleTime,
        queryFn: (context) => listProviders(context).catch(() => []),
      }),
      queryOptions({
        ...signUp,
        staleTime,
        queryFn: (context) => getSignUp(context).catch(() => ({ open: false })),
      }),
    ],
  })
  return { providers: found.data, signUpOpen: status.data.open }
}

export type SignInProviders = ReturnType<typeof useWaysIn>["providers"]
