import { z } from "zod"
import type { Grants } from "@def9/admin-kit/host"
import { Def9Error } from "@def9/client"
import {
  MutationCache,
  QueryCache,
  QueryClient,
  type Query,
} from "@tanstack/react-query"

/**
 * Whether the visitor may use the admin. Staff may open it app-wide. Someone
 * who may only open it inside a tenant, such as an organization's owner,
 * picks one first.
 */
export type AccessState =
  | {
      kind: "allowed"
      staff: boolean
      grants: Grants
      userId: string
      collectsUsage: boolean
      /** Whether they still have to decide what the app shares with Def9. */
      asksAboutUsage: boolean
    }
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

const accessResult = z.object({
  userId: z.string(),
  permissions: z.array(z.string()),
  collectsUsage: z.boolean().default(false),
  asksAboutUsage: z.boolean().default(false),
})
type Answer = z.infer<typeof accessResult> | "signed-out" | "denied"

async function ask(query: AccessQuery, signal: AbortSignal): Promise<Answer> {
  try {
    return accessResult.parse(await query.queryOptions().queryFn({ signal }))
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
  /** What one person's session can read, unlike a brand, which anyone can. */
  const personal = {
    predicate: ({ queryKey: [owner], meta }: Query) =>
      owner !== queryKey[0] && !meta?.public,
  }
  async function readAccess(signal: AbortSignal): Promise<AccessState> {
    const appWide = await ask(app, signal)
    if (appWide === "signed-out") return { kind: "signed-out" }
    const staff = appWide !== "denied"
    const global = staff ? appWide.permissions : []
    if (tenant) {
      const inside = await ask(tenant, signal)
      if (inside === "signed-out") return { kind: "signed-out" }
      if (inside !== "denied" && staff && inside.userId !== appWide.userId)
        return { kind: "signed-out" }
      return inside !== "denied"
        ? {
            kind: "allowed",
            staff,
            userId: inside.userId,
            collectsUsage: inside.collectsUsage,
            asksAboutUsage: staff && appWide.asksAboutUsage,
            grants: { global, current: inside.permissions },
          }
        : { kind: "tenant-denied", staff }
    }
    if (staff)
      return {
        kind: "allowed",
        staff,
        userId: appWide.userId,
        collectsUsage: appWide.collectsUsage,
        asksAboutUsage: appWide.asksAboutUsage,
        grants: { global, current: global },
      }
    return tenants ? { kind: "choose" } : { kind: "denied" }
  }
  const options = {
    queryKey,
    async queryFn({ signal }: { signal: AbortSignal }) {
      const next = await readAccess(signal)
      const previous = queryClient.getQueryData<AccessState>(queryKey)
      if (
        !signal.aborted &&
        previous &&
        JSON.stringify(previous) !== JSON.stringify(next)
      ) {
        await queryClient.cancelQueries(personal)
        queryClient.removeQueries(personal)
      }
      return next
    },
    retry: app.queryOptions().retry,
    staleTime: 0,
    refetchInterval: 60000,
  }

  /** Forgets the previous user's data, then asks the server again. */
  async function refresh() {
    await queryClient.cancelQueries()
    queryClient.removeQueries(personal)
    // A brand that couldn't be found may be open to them now. It stays on the
    // page until there is another answer.
    void queryClient.invalidateQueries({
      predicate: ({ meta }) => meta?.public === true,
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
    mutationCache: new MutationCache({
      onError: leaveIfSignedOut,
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey })
      },
    }),
  })

  return { queryClient, options, refresh }
}

export type Access = ReturnType<typeof createAccess>
