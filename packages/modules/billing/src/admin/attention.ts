import type { z } from "zod"

import type { contract } from "../contract.ts"
import { countOf, formatCount } from "./format.ts"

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

/** What the list of customers calls a price that no plan in the config has. */
export const otherPrice = "other_price"

/** The prices in the config that nobody can pay at the moment. */
export const brokenPrices = ({ plans }: Setup) =>
  plans.flatMap(({ prices }) => prices.filter(({ problem }) => problem))

/** Whether the last thing the provider said had to be fetched, so events get lost. */
export function losesEvents({ webhook }: Setup) {
  const { secret, lastReceivedAt, lastMissedAt } = webhook
  if (!secret || !lastMissedAt) return false
  return !lastReceivedAt || lastMissedAt > lastReceivedAt
}

/** Whether people can't be sent back to the app after they pay. */
export const lacksAppUrl = ({ key, testMode, appUrl }: Setup) =>
  key !== "missing" && !testMode && appUrl === null

/** Everything that needs work, the most urgent first. */
export function attention(
  { subscriptions, plans, failedEvents }: Overview,
  setup: Setup
): Problem[] {
  const broken = brokenPrices(setup).length
  const provider = setup.provider.name
  const unknown = plans.find(({ plan }) => plan === null)?.subscriptions ?? 0
  const { past_due, unpaid } = subscriptions
  const problems: (Problem | false)[] = [
    setup.key === "missing" && {
      text: `Nobody can pay, because the app has no ${provider} key.`,
      link: `Connect ${provider}`,
      to: "/connection",
    },
    setup.key === "refused" && {
      text: `Nobody can pay, because ${provider} refuses the app’s key.`,
      link: "Check the key",
      to: "/connection",
    },
    lacksAppUrl(setup) && {
      text: `Nobody can pay, because ${provider} doesn’t know where to send people back to.`,
      link: "Set the address",
      to: "/connection",
    },
    broken > 0 && {
      text: `${countOf(broken, "price")} in your config can’t be sold.`,
      link: "See why",
      to: "/plans",
    },
    past_due > 0 && {
      text: `${countOf(past_due, "customer has", "customers have")} a late payment. They keep their plan for now.`,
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
      text:
        unknown === 1
          ? `1 subscription gives no plan, because its price isn’t in your config. Add the price to a plan, or change it in ${provider}.`
          : `${formatCount(unknown)} subscriptions give no plan, because their prices aren’t in your config. Add the prices to a plan, or change them in ${provider}.`,
      link: "See who",
      to: "/customers",
      search: { status: otherPrice },
    },
    failedEvents > 0 && {
      text: `${countOf(failedEvents, `${provider} event`)} couldn’t be handled.`,
      link: "See why",
      to: "/connection",
      search: { status: "failed" },
    },
    setup.key === "working" &&
      !setup.webhook.secret && {
        text: `${provider}’s events don’t reach the app yet, so changes can take an hour to show.`,
        link: "Set it up",
        to: "/connection",
      },
    losesEvents(setup) && {
      text: `${provider}’s last event never arrived, so changes can take an hour to show.`,
      link: "Check the endpoint",
      to: "/connection",
    },
  ]
  return problems.filter((problem) => problem !== false)
}
