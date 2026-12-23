import type { z } from "zod"

import type { contract } from "../contract.ts"
import { countOf } from "./format.ts"

type Operations = (typeof contract)["operations"]
export type Overview = z.output<Operations["getOverview"]["output"]>
export type Setup = z.output<Operations["getSetup"]["output"]>

type Problem = {
  text: string
  /** What the link does about it. */
  link: string
  to: string
  search?: Record<string, string>
}

/** The prices in the config that nobody can pay at the moment. */
export const brokenPrices = ({ plans }: Setup) =>
  plans.flatMap(({ prices }) => prices.filter(({ problem }) => problem))

/** Whether the last thing Stripe said had to be fetched, so events get lost. */
export function losesEvents({ webhook }: Setup) {
  const { secret, lastReceivedAt, lastMissedAt } = webhook
  if (!secret || !lastMissedAt) return false
  return !lastReceivedAt || lastMissedAt > lastReceivedAt
}

/** Whether Stripe can't send people back to the app after they pay. */
export const lacksAppUrl = ({ key, testMode, appUrl }: Setup) =>
  key !== "missing" && !testMode && appUrl === null

/** Everything that needs work, the most urgent first. */
export function attention(
  { subscriptions, plans, failedEvents }: Overview,
  setup: Setup
): Problem[] {
  const broken = brokenPrices(setup).length
  const unknown = plans.find(({ plan }) => plan === null)?.subscriptions ?? 0
  const { past_due, unpaid } = subscriptions
  const problems: (Problem | false)[] = [
    setup.key === "missing" && {
      text: "Nobody can pay, because the app has no Stripe key.",
      link: "Connect Stripe",
      to: "/stripe",
    },
    setup.key === "refused" && {
      text: "Nobody can pay, because Stripe refuses the app’s key.",
      link: "Check the key",
      to: "/stripe",
    },
    lacksAppUrl(setup) && {
      text: "Nobody can pay, because Stripe doesn’t know where to send people back to.",
      link: "Set the address",
      to: "/stripe",
    },
    broken > 0 && {
      text: `${countOf(broken, "price")} in your config can’t be sold.`,
      link: "See why",
      to: "/plans",
    },
    past_due > 0 && {
      text: `${countOf(past_due, "customer has", "customers have")} a late payment. Stripe tries it again.`,
      link: "See who",
      to: "/customers",
      search: { status: "past_due" },
    },
    unpaid > 0 && {
      text: `${countOf(unpaid, "customer")} lost their plan over an unpaid invoice.`,
      link: "See who",
      to: "/customers",
      search: { status: "unpaid" },
    },
    unknown > 0 && {
      text: `${countOf(unknown, "subscription has", "subscriptions have")} a price that no plan in your config has, so its plan doesn’t apply.`,
      link: "See customers",
      to: "/customers",
    },
    failedEvents > 0 && {
      text: `${countOf(failedEvents, "Stripe event")} couldn’t be handled.`,
      link: "See why",
      to: "/stripe",
      search: { status: "failed" },
    },
    setup.key === "working" &&
      !setup.webhook.secret && {
        text: "Stripe’s events don’t reach the app yet, so changes can take an hour to show.",
        link: "Set it up",
        to: "/stripe",
      },
    losesEvents(setup) && {
      text: "Stripe’s last event never arrived, so changes can take an hour to show.",
      link: "Check the endpoint",
      to: "/stripe",
    },
  ]
  return problems.filter((problem) => problem !== false)
}
