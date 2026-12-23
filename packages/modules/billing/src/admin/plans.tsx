import {
  AdminPage,
  ModuleLink,
  useModule,
  usePermission,
} from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Badge } from "@def9/ui/components/badge"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { RefreshIcon } from "@hugeicons/core-free-icons"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"

import { contract, permissions } from "../contract.ts"
import type { Setup } from "./attention.ts"
import { formatCount, formatDateTime, priceText } from "./format.ts"
import { Failure, Section, TestMode } from "./parts.tsx"

type Plan = Setup["plans"][number]
type Price = Plan["prices"][number]

/** What's wrong with a price, and what to do about it. */
const problems: Record<
  NonNullable<Price["problem"]>,
  { label: string; fix: string }
> = {
  missing: {
    label: "Not in Stripe",
    fix: "Stripe has no price with this lookup key or ID. Create it there, or correct it in the config.",
  },
  inactive: {
    label: "Archived",
    fix: "This price is archived in Stripe. Restore it there, or name another one in the config.",
  },
  wrong_interval: {
    label: "Wrong period",
    fix: "Stripe charges this price on another schedule than the config says. Name one that’s paid once in this period.",
  },
  not_fixed: {
    label: "Not a fixed price",
    fix: "It has tiers, metered usage or an amount people choose. Use a recurring price with one amount.",
  },
  shared_product: {
    label: "Shared product",
    fix: "Another plan’s price belongs to the same product in Stripe, so the two can’t be told apart. Give each plan its own product.",
  },
}

/** Why the app doesn't know what the prices cost yet, and what helps. */
const unread = {
  missing: {
    severity: "warning",
    title: "The app isn’t connected to Stripe",
    text: "Nobody can pay yet, and the app can’t read what these prices cost.",
    link: "Connect Stripe",
  },
  refused: {
    severity: "warning",
    title: "Stripe refuses the app’s key",
    text: "Nobody can pay, and the app can’t read what these prices cost.",
    link: "Check the key",
  },
  unreachable: {
    severity: "info",
    title: "Stripe didn’t answer",
    text: "The app reads what these prices cost as soon as it does.",
    link: null,
  },
  working: null,
} as const

function Unread({ setup: { key, plans, pricesReadAt } }: { setup: Setup }) {
  const reason = unread[key]
  const sold = plans.some(({ prices }) => prices.length)
  if (pricesReadAt !== null || !reason || !sold) return null
  return (
    <Alert severity={reason.severity}>
      <AlertTitle>{reason.title}</AlertTitle>
      <AlertDescription>{reason.text}</AlertDescription>
      {reason.link ? (
        <AlertAction>
          <ModuleLink
            to="/stripe"
            className={buttonVariants({ variant: "outline" })}
          >
            {reason.link}
          </ModuleLink>
        </AlertAction>
      ) : null}
    </Alert>
  )
}

/** The plans in the config, next to what Stripe says about their prices. */
export default function Plans() {
  const { q } = useModule(contract)
  const { data: setup } = useSuspenseQuery(q.getSetup.queryOptions({}))
  const manage = usePermission(contract, permissions.customers.manage)
  const refresh = useMutation(q.refreshPlans.mutationOptions())
  const { plans, pricesReadAt } = setup

  return (
    <AdminPage
      title="Plans"
      description="What people can subscribe to. Plans live in your config, and their amounts in Stripe."
      actions={
        <div className="flex flex-wrap items-center gap-space-small">
          <TestMode on={setup.testMode} />
          {manage && setup.key !== "missing" ? (
            <Button
              variant="outline"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate({})}
            >
              <Icon icon={RefreshIcon} data-icon="inline-start" />
              {refresh.isPending ? "Reading prices…" : "Refresh prices"}
            </Button>
          ) : null}
        </div>
      }
    >
      <Failure message={refresh.error?.message} />
      <Unread setup={setup} />
      {plans.map((plan) => (
        <PlanSection key={plan.id} plan={plan} read={pricesReadAt !== null} />
      ))}
      {pricesReadAt ? (
        <p className="border-t pt-space-medium text-xs text-muted-foreground">
          Read from Stripe on {formatDateTime(pricesReadAt)}. The app reads
          prices again every hour, and when Stripe says that one changed.
        </p>
      ) : null}
    </AdminPage>
  )
}

function PlanSection({ plan, read }: { plan: Plan; read: boolean }) {
  const limits = Object.entries(plan.limits)
  return (
    <Section
      title={plan.name}
      description={
        <>
          <span className="block font-mono text-xs/5">{plan.id}</span>
          {plan.description}
        </>
      }
    >
      <div className="grid w-full gap-space-medium text-[0.8125rem]">
        {plan.free ? (
          <p className="text-pretty">
            Free, for everyone without a subscription.
          </p>
        ) : (
          <ul className="divide-y border-y">
            {plan.prices.map((price) => (
              <PriceRow key={price.interval} price={price} read={read} />
            ))}
          </ul>
        )}
        {plan.trialDays ? (
          <p>The first {plan.trialDays} days are free, once per customer.</p>
        ) : null}
        {plan.features.length ? (
          <p className="text-pretty text-muted-foreground">
            {plan.features.join(" · ")}
          </p>
        ) : null}
        {limits.length ? (
          <dl className="flex flex-wrap gap-x-space-large gap-y-space-xsmall">
            {limits.map(([name, limit]) => (
              <div key={name} className="flex gap-space-small">
                <dt className="font-mono text-xs/5 text-muted-foreground">
                  {name}
                </dt>
                <dd className="tabular-nums">
                  {limit === null ? "No limit" : formatCount(limit)}
                </dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
    </Section>
  )
}

function PriceRow({ price, read }: { price: Price; read: boolean }) {
  const { interval, reference, amount, currency } = price
  const problem = price.problem ? problems[price.problem] : null
  const cost =
    amount !== null && currency !== null
      ? priceText({
          amount,
          currency,
          interval: price.problem === "wrong_interval" ? null : interval,
        })
      : null
  return (
    <li className="grid gap-space-xsmall py-space-small">
      <div className="flex items-start justify-between gap-space-medium">
        <p className="flex min-w-0 flex-wrap gap-x-space-medium">
          <span className="w-14">
            {interval === "month" ? "Monthly" : "Yearly"}
          </span>
          <code className="font-mono text-xs/5 wrap-anywhere text-muted-foreground">
            {reference}
          </code>
        </p>
        <p className="flex shrink-0 items-center gap-space-medium">
          {cost ? <span className="tabular-nums">{cost}</span> : null}
          {problem ? (
            <Badge variant="warning">{problem.label}</Badge>
          ) : read ? (
            <Badge variant="success">Ready</Badge>
          ) : (
            <Badge>Not read yet</Badge>
          )}
        </p>
      </div>
      {problem ? (
        <p className="max-w-prose text-pretty text-muted-foreground">
          {problem.fix}
        </p>
      ) : null}
    </li>
  )
}
