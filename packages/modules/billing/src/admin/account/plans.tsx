import { useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Tabs, TabsList, TabsTrigger } from "@def9/ui/components/tabs"
import { useState } from "react"
import type { z } from "zod"

import { formatMoney } from "../../client/index.ts"
import { contract } from "../../contract.ts"
import type { Account, Plan } from "../../contract/schemas.ts"
import { formatDate, priceText } from "../format.ts"
import { Failure } from "../parts.tsx"
import { thisPage, type ProviderPages } from "./provider-page.ts"

type Current = z.output<typeof Account>
type Offer = z.output<typeof Plan>
type Price = Offer["prices"][number]
type Interval = Price["interval"]

const periods: { value: Interval; label: string; adverb: string }[] = [
  { value: "month", label: "Monthly", adverb: "monthly" },
  { value: "year", label: "Yearly", adverb: "yearly" },
]

/** Every plan as a row, with its price and the one thing to do with it. */
export function PlanChoice({
  account,
  plans,
  pages,
}: {
  account: Current
  plans: Offer[]
  pages: ProviderPages
}) {
  const { subscription, canPay } = account
  const [interval, setInterval] = useState<Interval>(
    subscription?.interval ?? "month"
  )
  if (plans.every(({ free }) => free)) return null

  const offered = new Set(
    plans.flatMap(({ prices }) => prices.map((price) => price.interval))
  )
  /** The chosen period's price, or the only one a plan has. */
  const priceOf = ({ prices }: Offer) =>
    prices.find((price) => price.interval === interval) ?? prices.at(0)
  const first = plans.find((plan) => priceOf(plan))

  return (
    <section
      aria-labelledby="plans"
      className="grid gap-space-medium border-t pt-space-xlarge"
    >
      <div className="flex flex-wrap items-end justify-between gap-space-medium">
        <div className="grid gap-space-xsmall">
          <h2 id="plans" className="text-sm font-semibold">
            Plans
          </h2>
          {canPay ? (
            <p className="max-w-prose text-pretty text-muted-foreground">
              {hint(subscription, pages.provider)}
            </p>
          ) : null}
        </div>
        {offered.size > 1 ? (
          <Tabs
            value={interval}
            onValueChange={(next) => setInterval(next as Interval)}
          >
            <TabsList aria-label="Pay">
              {periods.map(({ value, label }) => (
                <TabsTrigger key={value} value={value}>
                  {label}
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>
        ) : null}
      </div>
      <ul className="divide-y border-t">
        {plans.map((plan) => (
          <li
            key={plan.id}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-space-large gap-y-space-small py-space-medium sm:grid-cols-[minmax(0,1fr)_9rem_9rem]"
          >
            <div className="col-span-full grid min-w-0 content-start gap-space-xsmall sm:col-span-1">
              <h3 className="font-medium">{plan.name}</h3>
              {plan.description ? (
                <p className="text-pretty text-muted-foreground">
                  {plan.description}
                </p>
              ) : null}
              {plan.features.length ? (
                <p className="text-pretty text-muted-foreground">
                  {plan.features.join(" · ")}
                </p>
              ) : null}
            </div>
            <Cost
              plan={plan}
              price={priceOf(plan)}
              trial={account.trialAvailable && !subscription}
            />
            <div className="justify-self-end">
              <PlanAction
                account={account}
                plan={plan}
                price={priceOf(plan)}
                primary={plan === first}
                pages={pages}
              />
            </div>
            <div className="col-span-full empty:hidden">
              <Failure message={pages.problem(requestName(plan))} />
            </div>
          </li>
        ))}
      </ul>
    </section>
  )
}

/** A plan can have any ID, so it can't be mistaken for another button. */
const requestName = ({ id }: Offer) => `plan:${id}`

function hint(subscription: Current["subscription"], provider: string) {
  if (!subscription) {
    return `You pay on ${provider}’s page, and you can cancel at any time.`
  }
  if (subscription.endsAt) return "Keep your plan first to switch to another."
  if (subscription.status === "paused") {
    return "You can switch once your plan runs again."
  }
  if (!canSwitch(subscription)) {
    return "You can switch once the payment that’s due has gone through."
  }
  return `${provider} shows what a switch costs before you confirm it.`
}

/** What a plan's row says while the subscription to it doesn't give it. */
const waiting: Partial<
  Record<NonNullable<Current["subscription"]>["status"], string>
> = { incomplete: "Not started", paused: "Paused" }

const canSwitch = ({ status, endsAt }: NonNullable<Current["subscription"]>) =>
  (status === "active" || status === "trialing") && !endsAt

function Cost({
  plan,
  price,
  trial,
}: {
  plan: Offer
  price: Price | undefined
  trial: boolean
}) {
  if (plan.free) return <p className="sm:text-right">Free</p>
  if (!price) {
    return <p className="text-muted-foreground sm:text-right">Not available</p>
  }
  const notes = [
    trial && plan.trialDays ? `First ${plan.trialDays} days free` : null,
    price.interval === "year"
      ? `${formatMoney({ ...price, amount: Math.round(price.amount / 12) })} a month`
      : null,
  ].filter((note) => note !== null)
  return (
    <div className="grid content-start tabular-nums sm:text-right">
      <p className="font-medium">{priceText(price)}</p>
      {notes.map((note) => (
        <p key={note} className="text-xs/5 text-muted-foreground">
          {note}
        </p>
      ))}
    </div>
  )
}

/** A plan's button, or what stands in for it. */
function PlanAction({
  account: { plan: current, subscription, canPay, trialAvailable },
  plan,
  price,
  primary,
  pages: { open, opening, provider },
}: {
  account: Current
  plan: Offer
  price: Price | undefined
  primary: boolean
  pages: ProviderPages
}) {
  const { api } = useModule(contract)
  const note = (text: string) => (
    <p className="text-right text-muted-foreground">{text}</p>
  )
  if (plan.free) {
    if (!subscription) return note("Current plan")
    if (current?.id === plan.id) return note("Applies for now")
    return note(
      subscription.endsAt
        ? `From ${formatDate(subscription.endsAt)}`
        : "Applies if you cancel"
    )
  }
  const held = subscription?.plan?.id === plan.id
  if (held && (!price || price.interval === subscription.interval)) {
    return note(
      current?.id === plan.id
        ? "Current plan"
        : (waiting[subscription.status] ?? "On hold")
    )
  }
  if (!canPay || !price || (subscription && !canSwitch(subscription))) {
    return null
  }

  const { interval } = price
  const adverb = periods.find(({ value }) => value === interval)?.adverb
  const [label, name] = !subscription
    ? plan.trialDays && trialAvailable
      ? ["Start trial", `Start trial of ${plan.name}`]
      : ["Subscribe", `Subscribe to ${plan.name}`]
    : held
      ? [`Switch to ${adverb}`, `Switch to ${adverb} payments`]
      : ["Switch", `Switch to ${plan.name}`]
  const request = { plan: plan.id, interval, returnTo: thisPage() }
  const requested = requestName(plan)
  return (
    <Button
      variant={primary && !subscription ? "default" : "outline"}
      aria-label={opening === requested ? undefined : name}
      disabled={opening !== null}
      onClick={() =>
        open({
          name: requested,
          ask: () =>
            subscription ? api.changePlan(request) : api.startCheckout(request),
          done: subscription ? `You switched to ${plan.name}` : undefined,
        })
      }
    >
      {opening === requested ? `Opening ${provider}…` : label}
    </Button>
  )
}
