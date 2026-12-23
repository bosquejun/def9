import { isError, useModule } from "@def9/admin-kit"
import { toast } from "@def9/ui/components/sonner"
import { useMutation, useQueryClient } from "@tanstack/react-query"
import { useEffect, useState } from "react"

import { contract } from "../../contract.ts"
import { formatDate } from "../format.ts"

type Request = {
  /** Names the button that asked, so only that one says how it goes. */
  name: string
  ask: () => Promise<{ data: { url: string | null } }>
}

/** Where Stripe sends people back to: this page, without its search. */
export const thisPage = () => window.location.origin + window.location.pathname

/**
 * Opens one of Stripe's pages in this tab. Its address only arrives after the
 * click, and browsers block a new tab that opens that late.
 */
export function useStripePage() {
  const { id } = useModule(contract)
  const client = useQueryClient()
  const page = useMutation({
    async mutationFn({ ask }: Request) {
      const { data } = await ask()
      if (data.url) return data.url
      throw new Error("Stripe no longer has a page for this.")
    },
    onSuccess: (url) => window.location.assign(url),
  })
  const { reset } = page
  useEffect(() => {
    // The browser's back button can bring this page back just as it was left.
    const onReturn = ({ persisted }: PageTransitionEvent) => {
      if (!persisted) return
      reset()
      void client.invalidateQueries({ queryKey: [id] })
    }
    window.addEventListener("pageshow", onReturn)
    return () => window.removeEventListener("pageshow", onReturn)
  }, [client, id, reset])

  return {
    open: page.mutate,
    /** The name of the page that is opening, until this one goes away. */
    opening: page.isPending || page.isSuccess ? page.variables.name : null,
    /** Why a page didn't open, to show next to the button that asked. */
    problem: (...names: string[]) =>
      page.isError && names.includes(page.variables.name)
        ? page.error.message
        : undefined,
  }
}

export type StripePages = ReturnType<typeof useStripePage>

const parameter = "billing"
const readOutcome = () =>
  new URLSearchParams(window.location.search).get(parameter)

/**
 * Greets someone who comes back from Stripe. Its events may still be on their
 * way, so this reads the subscription from Stripe first. True until that's
 * done, when the page would still show what they had before.
 */
export function useReturnFromStripe() {
  const { api, q } = useModule(contract)
  const { mutateAsync: refresh } = useMutation(
    q.refreshAccount.mutationOptions()
  )
  const [checking, setChecking] = useState(() =>
    ["subscribed", "changed"].includes(readOutcome() ?? "")
  )

  useEffect(() => {
    const outcome = readOutcome()
    if (outcome === null) return
    // Reloading the page shouldn't greet them again.
    const address = new URL(window.location.href)
    address.searchParams.delete(parameter)
    window.history.replaceState(window.history.state, "", address)
    if (outcome === "canceled") return

    refresh({})
      .then(({ subscription, plan }) => {
        if (outcome !== "subscribed" && outcome !== "changed") return
        const applies =
          subscription?.status === "active" ||
          subscription?.status === "trialing"
        if (!applies || !plan) return tellToWait()
        toast.success(
          outcome === "subscribed"
            ? `Welcome to ${plan.name}`
            : `You switched to ${plan.name}`,
          {
            description: subscription.trialEndsAt
              ? `Your first payment is on ${formatDate(subscription.trialEndsAt)}.`
              : undefined,
          }
        )
      })
      .catch((error: unknown) => {
        // Someone opened a link that was meant for whoever paid.
        if (isError(error, api.refreshAccount, "MANAGE_REQUIRED")) return
        if (outcome !== "updated") tellToWait()
      })
      .finally(() => setChecking(false))
  }, [api, refresh])

  return checking
}

function tellToWait() {
  toast.info("Stripe is still working on the payment", {
    description: "Reload this page in a minute to see your plan.",
  })
}
