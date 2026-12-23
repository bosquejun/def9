import { ModuleLink, useWebhookUrl } from "@def9/admin-kit"
import type { ReactNode } from "react"

import { contract } from "../contract.ts"
import { isLoopback } from "../env.ts"
import { stripeEvents } from "../stripe-events.ts"
import {
  brokenPrices,
  lacksAppUrl,
  losesEvents,
  type Setup,
} from "./attention.ts"
import { countOf, formatDateTime } from "./format.ts"
import { Copyable, linkStyle } from "./parts.tsx"

/** One part of the connection: whether it works, and what to do if not. */
export type Step = {
  id: "key" | "prices" | "events" | "address"
  title: string
  /** `todo` needs someone now. `waiting` needs something else first. */
  state: "ok" | "problem" | "todo" | "waiting" | "optional"
  text: ReactNode
  /** What to do, in order. */
  tasks?: { id: string; content: ReactNode }[]
  /** Settings or a link worth having at hand once it works. */
  more?: ReactNode
}

/** A page of Stripe's dashboard, for the kind of key the app has. */
function DashboardLink({
  page,
  setup: { key, testMode },
  children,
}: {
  page: "apikeys" | "webhooks"
  setup: Setup
  children: string
}) {
  // A first key is best a test one.
  const mode = testMode || key === "missing" ? "test/" : ""
  return (
    <a
      href={`https://dashboard.stripe.com/${mode}${page}`}
      target="_blank"
      rel="noreferrer"
      className={linkStyle}
    >
      {children}
      <span className="sr-only"> (opens a new tab)</span>
    </a>
  )
}

const restart = {
  id: "restart",
  content: "Restart the app, then reload this page.",
}

/** Setting an environment variable, with its name ready to paste. */
const variable = (name: string, text: string) => ({
  id: name,
  content: (
    <>
      <p>{text}</p>
      <Copyable label={`${name}=`} text={`${name}=`} />
    </>
  ),
})

function keyStep(setup: Setup): Step {
  const { key, testMode } = setup
  const step = { id: "key", title: "Secret key" } as const
  if (key === "working") {
    return {
      ...step,
      state: "ok",
      text: testMode
        ? "Stripe accepts it. It’s a test key, so no real money moves."
        : "Stripe accepts it. It’s a live key, so payments are real.",
    }
  }
  if (key === "unreachable") {
    return {
      ...step,
      state: "problem",
      text: "Stripe didn’t answer, so this couldn’t be checked. Reload the page in a minute.",
    }
  }
  const missing = key === "missing"
  return {
    ...step,
    state: missing ? "todo" : "problem",
    text: missing
      ? "It lets the app take payments. Start with a test key, which moves no real money."
      : "Stripe refuses it. It may be revoked, or a restricted key without the permissions it needs.",
    tasks: [
      {
        id: "open",
        content: (
          <p>
            {missing
              ? "Create a key under "
              : "Check the key, or create one, under "}
            <DashboardLink page="apikeys" setup={setup}>
              API keys in Stripe
            </DashboardLink>
            .
          </p>
        ),
      },
      variable(
        "DEF9_BILLING_STRIPE_SECRET_KEY",
        "Paste it after this name in the app’s environment:"
      ),
      restart,
    ],
  }
}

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
      text: "They’re read from Stripe once the key works. There’s nothing to do here.",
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

function eventsStep(setup: Setup, address: string): Step {
  const step = { id: "events", title: "Events" } as const
  const local = isLoopback(new URL(address))
  const { secret, lastReceivedAt, lastMissedAt } = setup.webhook
  const settings = local ? (
    <Copyable
      label="the command"
      // Newer versions of the CLI refuse to forward without --all-snapshot.
      text={`stripe listen --all-snapshot --forward-to ${address.replace(/^https?:\/\//, "")}`}
    />
  ) : (
    <EndpointSettings address={address} />
  )
  if (!secret) {
    return {
      ...step,
      // Before there's a key, Stripe has nothing to say.
      state: setup.key === "missing" ? "waiting" : "todo",
      text: local
        ? "They tell the app about changes right away, instead of once an hour. Stripe can’t reach this computer, so its CLI passes them on."
        : "They tell the app about changes right away, instead of once an hour.",
      tasks: [
        {
          id: "send",
          content: (
            <>
              {local ? (
                <p>
                  Run this with the Stripe CLI, 1.51 or newer, and keep it
                  running:
                </p>
              ) : (
                <p>
                  Add an endpoint under{" "}
                  <DashboardLink page="webhooks" setup={setup}>
                    Webhooks in Stripe
                  </DashboardLink>
                  , with these settings:
                </p>
              )}
              {settings}
            </>
          ),
        },
        variable(
          "DEF9_BILLING_STRIPE_WEBHOOK_SECRET",
          local
            ? "Paste the signing secret it prints after this name in the app’s environment:"
            : "Paste its signing secret after this name in the app’s environment:"
        ),
        restart,
      ],
    }
  }
  if (losesEvents(setup)) {
    return {
      ...step,
      state: "problem",
      text: `The last event never arrived, and the hourly check found it on ${formatDateTime(lastMissedAt ?? "")}. ${
        local
          ? "Keep this command running while the app does."
          : "Check in Stripe that the endpoint has these settings and isn’t disabled."
      }`,
      more: (
        <>
          {local ? null : (
            <DashboardLink page="webhooks" setup={setup}>
              Open webhooks in Stripe
            </DashboardLink>
          )}
          {settings}
        </>
      ),
    }
  }
  return {
    ...step,
    state: lastReceivedAt ? "ok" : "waiting",
    text: lastReceivedAt
      ? `The last one arrived on ${formatDateTime(lastReceivedAt)}.`
      : "The signing secret is set. The first event comes with the first change in Stripe, such as a new subscription.",
    more: settings,
  }
}

function EndpointSettings({ address }: { address: string }) {
  return (
    <dl className="grid w-full gap-space-small">
      <div className="grid gap-space-xsmall">
        <dt className="text-muted-foreground">Endpoint address</dt>
        <dd>
          <Copyable label="the endpoint address" text={address} />
        </dd>
      </div>
      <div className="grid gap-space-xsmall">
        <dt className="text-muted-foreground">Payload format</dt>
        <dd>Snapshot</dd>
      </div>
      <div className="grid gap-space-xsmall">
        <dt className="text-muted-foreground">Events to send</dt>
        <dd className="max-w-prose font-mono text-xs/5 wrap-anywhere">
          {stripeEvents.join(", ")}
        </dd>
      </div>
    </dl>
  )
}

function addressStep(setup: Setup): Step {
  const step = { id: "address", title: "App address" } as const
  if (setup.appUrl) {
    return {
      ...step,
      state: "ok",
      text: (
        <>
          Stripe sends people back to{" "}
          <span className="break-all text-foreground">{setup.appUrl}</span>.
        </>
      ),
    }
  }
  return {
    ...step,
    state: lacksAppUrl(setup) ? "problem" : "optional",
    text: lacksAppUrl(setup)
      ? "Nobody can pay until it’s set, because Stripe has to send people back to your app."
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
  const address = useWebhookUrl(contract, "receiveStripeEvent")
  return [
    keyStep(setup),
    pricesStep(setup),
    eventsStep(setup, address),
    addressStep(setup),
  ]
}
