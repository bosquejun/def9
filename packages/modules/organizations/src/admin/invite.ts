import { Def9Error, useModule } from "@def9/admin-kit"
import { queryOptions, useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"

type Module = ReturnType<typeof useModule<typeof contract>>

/** The invite code in the address of an invite link, if any. */
export const inviteInAddress = () =>
  new URLSearchParams(window.location.search).get("invite") ?? ""

/** Asks what an invite is for. The answer is null when it doesn't work. */
export const inviteQuery = (
  { id, api }: Pick<Module, "id" | "api">,
  token: string
) =>
  queryOptions({
    queryKey: [id, "previewInvite", { token }],
    async queryFn() {
      try {
        return (await api.previewInvite({ token })).data
      } catch (error) {
        // Unknown, used and expired ones, and a link that was cut off.
        if (error instanceof Def9Error && error.kind === "bad_request")
          return null
        throw error
      }
    },
    staleTime: Number.POSITIVE_INFINITY,
    retry: false,
  })

/** What an invite is for, or null when it doesn't work. */
export const useInvite = (token: string) =>
  useSuspenseQuery(inviteQuery(useModule(contract), token)).data
