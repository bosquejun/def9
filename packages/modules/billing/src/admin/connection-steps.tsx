import { ModuleLink, useWebhookUrl } from "@def9/admin-kit"

import { contract } from "../contract.ts"
import { brokenPrices, lacksAppUrl, type Setup } from "./attention.ts"
import { countOf } from "./format.ts"
import { linkStyle } from "./parts.tsx"
import { restart, variable, type Step } from "./steps.tsx"
import { stripeSteps } from "./stripe/steps.tsx"

/** How to get each provider's key and events, by the provider's ID. */
const guides: Record<
  string,
  ((setup: Setup, address: string) => { key: Step; events: Step }) | undefined
> = { stripe: stripeSteps }

function pricesStep(setup: Setup): Step {
  const step = { id: "prices", title: "Prices" } as const
  const broken = brokenPrices(setup).length
  const paid = setup.plans.filter(({ free }) => !free).length
  const link = (label: string) => (
    <ModuleLink to="/plans" className={linkStyle}>
      {label}
    </ModuleLink>
  )
  if (!paid) {
    return {
      ...step,
      state: "waiting",
      text: "No plan in your config has a price yet, so there’s nothing to sell.",
    }
  }
  if (setup.pricesReadAt === null) {
    return {
      ...step,
      state: "waiting",
      text: `They’re read from ${setup.provider.name} once the key works. There’s nothing to do here.`,
    }
  }
  return broken
    ? {
        ...step,
        state: "problem",
        text: `${countOf(broken, "price")} in your config can’t be sold.`,
        more: link("See why"),
      }
    : {
        ...step,
        state: "ok",
        text: `People can pay for ${countOf(paid, "plan")}.`,
        more: link("See plans"),
      }
}

function addressStep(setup: Setup): Step {
  const step = { id: "address", title: "App address" } as const
  if (setup.appUrl) {
    return {
      ...step,
      state: "ok",
      text: (
        <>
          {setup.provider.name} sends people back to{" "}
          <span className="break-all text-foreground">{setup.appUrl}</span>.
        </>
      ),
    }
  }
  return {
    ...step,
    state: lacksAppUrl(setup) ? "problem" : "optional",
    text: lacksAppUrl(setup)
      ? `Nobody can pay until it’s set, because ${setup.provider.name} has to send people back to your app.`
      : "Only live payments need it, to send people back to your app.",
    tasks: [
      variable(
        "DEF9_BILLING_APP_URL",
        "Put your app’s address after this name in its environment:"
      ),
      restart,
    ],
  }
}

/** The parts of the connection, in the order to set them up. */
export function useConnectionSteps(setup: Setup): Step[] {
  const address = useWebhookUrl(contract, "receiveEvent")
  const guide = guides[setup.provider.id]?.(setup, address)
  return [
    ...(guide ? [guide.key] : []),
    pricesStep(setup),
    ...(guide ? [guide.events] : []),
    addressStep(setup),
  ]
}
