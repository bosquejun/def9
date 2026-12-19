import { Def9Error } from "@def9/client"
import { MutationCache, QueryCache, QueryClient } from "@tanstack/react-query"

/**
 * Whether the visitor may use the admin. Staff may open it app-wide. Someone
 * who may only open it inside a tenant, such as an organization's owner,
 * picks one first.
 */
export type AccessState =
  | { kind: "allowed"; staff: boolean }
  | { kind: "signed-out" }
  | { kind: "denied" }
  /** May only use the admin inside a tenant, and none is open. */
  | { kind: "choose" }
  /** The open tenant doesn't exist, or the visitor can't open it. */
  | { kind: "tenant-denied"; staff: boolean }

/** What the admin uses of its own `getAccess` query options. */
type AccessQuery = {
  queryOptions(): {
    queryFn: (context: { signal: AbortSignal }) => Promise<unknown>
    retry: (failureCount: number, error: Def9Error) => boolean
  }
}

type Answer = "allowed" | "signed-out" | "denied"

async function ask(query: AccessQuery, signal: AbortSignal): Promise<Answer> {
  try {
    await query.queryOptions().queryFn({ signal })
    return "allowed"
  } catch (error) {
    if (error instanceof Def9Error) {
      if (error.kind === "unauthenticated") return "signed-out"
      // A tenant the visitor can't open reads as missing.
      if (error.kind === "forbidden" || error.kind === "not_found") {
        return "denied"
      }
    }
    throw error
  }
}

/**
 * Tracks whether the visitor may use the admin. Only the server decides: the
 * admin shows a sign-in screen on 401 and an explanation on 403.
 * @param app Asks without a tenant, so it answers whether the visitor is staff.
 * @param tenant Asks inside the open tenant, when the address names one.
 * @param tenants Whether a module provides tenants to pick from.
 */
export function createAccess({
  app,
  tenant,
  tenants,
}: {
  app: AccessQuery
  tenant: AccessQuery | undefined
  tenants: boolean
}) {
  const queryKey = ["def9-admin", "access"]
  const options = {
    queryKey,
    async queryFn({ signal }: { signal: AbortSignal }): Promise<AccessState> {
      const appWide = await ask(app, signal)
      if (appWide === "signed-out") return { kind: "signed-out" }
      const staff = appWide === "allowed"
      if (tenant) {
        const inside = await ask(tenant, signal)
        if (inside === "signed-out") return { kind: "signed-out" }
        return inside === "allowed"
          ? { kind: "allowed", staff }
          : { kind: "tenant-denied", staff }
      }
      if (staff) return { kind: "allowed", staff }
      return tenants ? { kind: "choose" } : { kind: "denied" }
    },
    retry: app.queryOptions().retry,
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
