import { isLoopback } from "../../env.ts"
import { stripeEvents } from "../../stripe/events.ts"
import { losesEvents, type Setup } from "../attention.ts"
import { formatDateTime } from "../format.ts"
import { Copyable, linkStyle } from "../parts.tsx"
import { restart, variable, type Step } from "../steps.tsx"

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

/** What only Stripe needs: a key from its dashboard, and an endpoint there. */
export const stripeSteps = (setup: Setup, address: string) => ({
  key: keyStep(setup),
  events: eventsStep(setup, address),
})
