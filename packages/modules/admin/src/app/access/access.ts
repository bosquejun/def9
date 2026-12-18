import { Def9Error } from "@def9/client"
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

export type AccessState = "allowed" | "signed-out" | "denied"

/** What the admin uses of its own `getAccess` query options. */
type AccessQuery = {
  queryOptions(): {
    queryFn: (context: { signal: AbortSignal }) => Promise<unknown>
    retry: (failureCount: number, error: Def9Error) => boolean
  }
}

/**
 * Tracks whether the visitor may use the admin. Only the server decides: the
 * admin shows a sign-in screen on 401 and an explanation on 403.
 */
export function createAccess(getAccess: AccessQuery) {
  const { queryFn, retry } = getAccess.queryOptions()
  const queryKey = ["def9-admin", "access"]
  const options = {
    queryKey,
    async queryFn(context: { signal: AbortSignal }): Promise<AccessState> {
      try {
        await queryFn(context)
        return "allowed"
      } catch (error) {
        if (error instanceof Def9Error) {
          if (error.kind === "unauthenticated") return "signed-out"
          if (error.kind === "forbidden") return "denied"
        }
        throw error
      }
    },
    retry,
    staleTime: Number.POSITIVE_INFINITY,
  }

  /** Forgets the previous user's data, then asks the server again. */
  async function refresh() {
    await queryClient.cancelQueries()
    queryClient.removeQueries({
      predicate: (query) => query.queryKey[0] !== queryKey[0],
    })
    await queryClient.refetchQueries({ queryKey })
  }

  /** The session expired, or was ended on another device. */
  function leaveIfSignedOut(error: unknown) {
    if (error instanceof Def9Error && error.code === "UNAUTHENTICATED") {
      void refresh()
    }
  }

  const queryClient: QueryClient = new QueryClient({
    queryCache: new QueryCache({ onError: leaveIfSignedOut }),
    mutationCache: new MutationCache({ onError: leaveIfSignedOut }),
  })

  return { queryClient, options, refresh }
}

export type Access = ReturnType<typeof createAccess>
