import {
  AdminPage,
  ModuleLink,
  useModule,
  useModuleSearch,
  useWebhookUrl,
} from "@def9/admin-kit"
import { Icon } from "@def9/ui/components/icon"
import { Loader } from "@def9/ui/components/loader"
import {
  Alert02Icon,
  CheckmarkCircle02Icon,
  MinusSignCircleIcon,
} from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"

import { contract } from "../contract.ts"
import { isLoopback } from "../env.ts"
import { stripeEvents } from "../stripe-events.ts"
import {
  brokenPrices,
  lacksAppUrl,
  losesEvents,
  type Setup,
} from "./attention.ts"
import { Events, eventStatuses } from "./events.tsx"
import { countOf, formatDateTime } from "./format.ts"
import { Copyable, linkStyle, StatusFilter, TestMode } from "./parts.tsx"

/** Whether the app and Stripe can hear each other, and what Stripe sent. */
export default function StripeConnection() {
  const { q } = useModule(contract)
  const { data: setup } = useSuspenseQuery(q.getSetup.queryOptions({}))
  const [{ status }, change] = useModuleSearch<"status">()
  const chosen = eventStatuses.find(({ value }) => value === status)

  return (
    <AdminPage
      title="Stripe"
      description="Stripe takes the payments and keeps the prices. Its keys are environment variables, so they never show here."
      actions={<TestMode on={setup.testMode} />}
    >
      <section aria-labelledby="connection" className="grid gap-space-medium">
        <h2 id="connection" className="text-sm font-semibold">
          Connection
        </h2>
        <ul className="divide-y border-y">
          <KeyCheck setup={setup} />
          <PricesCheck setup={setup} />
          <EventsCheck setup={setup} />
          <AddressCheck setup={setup} />
        </ul>
      </section>
      <section aria-labelledby="events" className="grid gap-space-medium">
        <div className="flex flex-wrap items-end justify-between gap-space-medium">
          <div className="grid gap-space-xsmall">
            <h2 id="events" className="text-sm font-semibold">
              Events
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              What Stripe said in the last 30 days, the newest first.
            </p>
          </div>
          <StatusFilter
            statuses={eventStatuses}
            value={chosen?.value}
            onChange={(status) => void change({ status })}
          />
        </div>
        <Suspense fallback={<Loader label="Loading events…" />}>
          <Events status={chosen?.value} />
        </Suspense>
      </section>
    </AdminPage>
  )
}

const states = {
  ok: { icon: CheckmarkCircle02Icon, color: "text-success", label: "Works" },
  problem: { icon: Alert02Icon, color: "text-warning", label: "Problem" },
  waiting: {
    icon: MinusSignCircleIcon,
    color: "text-muted-foreground",
    label: "Not yet",
  },
}

/** One part of the connection: whether it works, and what to do if not. */
function Check({
  state,
  title,
  text,
  children,
}: {
  state: keyof typeof states
  title: string
  text: ReactNode
  children?: ReactNode
}) {
  const { icon, color, label } = states[state]
  return (
    <li className="flex gap-space-medium py-space-medium text-[0.8125rem]/5">
      <Icon icon={icon} className={`h-5 w-4 shrink-0 ${color}`} />
      <div className="grid min-w-0 flex-1 justify-items-start gap-space-xsmall">
        <h3 className="font-medium">
          {title}
          <span className="sr-only">: {label}</span>
        </h3>
        <p className="max-w-prose text-pretty text-muted-foreground">{text}</p>
        {children}
      </div>
    </li>
  )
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

/** The name of an environment variable, to set where the app runs. */
function Variable({ name }: { name: string }) {
  return (
    <code className="font-mono text-xs wrap-anywhere text-foreground">
      {name}
    </code>
  )
}

function KeyCheck({ setup }: { setup: Setup }) {
  const { key, testMode } = setup
  const text = {
    working: testMode
      ? "Stripe accepts it. It’s a test key, so no real money moves."
      : "Stripe accepts it. It’s a live key, so payments are real.",
    missing: (
      <>
        Not set. Create one under API keys in Stripe, set it as{" "}
        <Variable name="DEF9_BILLING_STRIPE_SECRET_KEY" /> and restart the app.
      </>
    ),
    refused: (
      <>
        Stripe refuses it. It may be revoked, or a restricted key without the
        permissions it needs. Change{" "}
        <Variable name="DEF9_BILLING_STRIPE_SECRET_KEY" /> and restart the app.
      </>
    ),
    unreachable:
      "Stripe didn’t answer, so this couldn’t be checked. Reload the page in a minute.",
  }[key]
  const state =
    key === "working" ? "ok" : key === "missing" ? "waiting" : "problem"
  return (
    <Check state={state} title="Secret key" text={text}>
      {key === "missing" || key === "refused" ? (
        <DashboardLink page="apikeys" setup={setup}>
          Open API keys in Stripe
        </DashboardLink>
      ) : null}
    </Check>
  )
}

function PricesCheck({ setup }: { setup: Setup }) {
  const broken = brokenPrices(setup).length
  const paid = setup.plans.filter(({ free }) => !free).length
  const link = (label: string) => (
    <ModuleLink to="/plans" className={linkStyle}>
      {label}
    </ModuleLink>
  )
  if (!paid) {
    return (
      <Check
        state="waiting"
        title="Prices"
        text="No plan in your config has a price yet, so there’s nothing to sell."
      />
    )
  }
  if (setup.pricesReadAt === null) {
    return (
      <Check
        state="waiting"
        title="Prices"
        text="They’re read from Stripe once the key works."
      />
    )
  }
  return broken ? (
    <Check
      state="problem"
      title="Prices"
      text={`${countOf(broken, "price")} in your config can’t be sold.`}
    >
      {link("See why")}
    </Check>
  ) : (
    <Check
      state="ok"
      title="Prices"
      text={`People can pay for ${countOf(paid, "plan")}.`}
    >
      {link("See plans")}
    </Check>
  )
}

function EventsCheck({ setup }: { setup: Setup }) {
  const address = useWebhookUrl(contract, "receiveStripeEvent")
  const local = isLoopback(new URL(address))
  const { secret, lastReceivedAt, lastMissedAt } = setup.webhook
  const lost = losesEvents(setup)
  const arrives = secret && lastReceivedAt !== null && !lost
  const text = !secret ? (
    <>
      Without them, the app asks Stripe for changes once an hour.{" "}
      {local
        ? "Stripe can’t reach this computer, so let the Stripe CLI, 1.51 or newer, pass its events on. It prints a signing secret: set it as "
        : "Add an endpoint in Stripe with the settings below, and set its signing secret as "}
      <Variable name="DEF9_BILLING_STRIPE_WEBHOOK_SECRET" /> and restart the
      app.
    </>
  ) : lost ? (
    `The last event never arrived, and the hourly check found it on ${formatDateTime(lastMissedAt ?? "")}. ${
      local
        ? "Keep this command running while the app does."
        : "Check in Stripe that the endpoint has these settings and isn’t disabled."
    }`
  ) : lastReceivedAt ? (
    `The last one arrived on ${formatDateTime(lastReceivedAt)}.`
  ) : (
    "The signing secret is set. The first event comes with the first change in Stripe, such as a new subscription."
  )
  // Before there's a key, Stripe has nothing to say.
  const waits = setup.key === "missing" || (secret && !lost)
  return (
    <Check
      state={arrives ? "ok" : waits ? "waiting" : "problem"}
      title="Events"
      text={text}
    >
      {local || arrives ? null : (
        <DashboardLink page="webhooks" setup={setup}>
          Open webhooks in Stripe
        </DashboardLink>
      )}
      <dl className="mt-space-xsmall grid w-full gap-space-small">
        {local ? (
          <div className="grid gap-space-xsmall">
            <dt className="text-muted-foreground">Command</dt>
            <dd>
              <Copyable
                label="the command"
                // Newer versions of the CLI refuse to forward without --all-snapshot.
                text={`stripe listen --all-snapshot --forward-to ${address.replace(/^https?:\/\//, "")}`}
              />
            </dd>
          </div>
        ) : (
          <>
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
          </>
        )}
      </dl>
    </Check>
  )
}

function AddressCheck({ setup }: { setup: Setup }) {
  const { appUrl } = setup
  return (
    <Check
      state={appUrl ? "ok" : lacksAppUrl(setup) ? "problem" : "waiting"}
      title="App address"
      text={
        appUrl ? (
          <>
            Stripe sends people back to{" "}
            <span className="break-all text-foreground">{appUrl}</span>.
          </>
        ) : (
          <>
            Not set. Live payments need it, to send people back to your app. Set{" "}
            <Variable name="DEF9_BILLING_APP_URL" />.
          </>
        )
      }
    />
  )
}
