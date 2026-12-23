import { ConfirmDialog, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { useMutation } from "@tanstack/react-query"
import type { z } from "zod"

import { contract } from "../../contract.ts"
import type { Account, Plan } from "../../contract/schemas.ts"
import { formatDate, priceText } from "../format.ts"
import { Failure, Section } from "../parts.tsx"
import { nextStep, SubscriptionBadge } from "../status.tsx"
import { PlanChoice } from "./plans.tsx"
import { thisPage, type StripePages } from "./stripe-page.ts"

type Current = z.output<typeof Account>
type Subscribed = NonNullable<Current["subscription"]>

/** What is paid for now, what else there is, and the ways to change it. */
export function PlanTab({
  account,
  plans,
  after,
  stripe,
}: {
  account: Current
  plans: z.output<typeof Plan>[]
  after: string
  stripe: StripePages
}) {
  const { subscription, canPay } = account
  return (
    <>
      <CurrentPlan account={account} />
      <PlanChoice account={account} plans={plans} stripe={stripe} />
      {subscription && canPay ? (
        <>
          <PaymentDetails stripe={stripe} />
          {subscription.endsAt ? null : (
            <Cancel subscription={subscription} after={after} />
          )}
        </>
      ) : null}
    </>
  )
}

/** What the plan's state means for the people who use it. */
function standing({ plan, subscription }: Current) {
  if (!subscription) {
    return plan ? "There’s nothing to pay." : "Choose a plan to get started."
  }
  const next = nextStep(subscription)
  if (next) return next
  if (subscription.status === "past_due") return "You keep it for now."
  return plan
    ? `For now, the ${plan.name} plan applies.`
    : "It doesn’t apply for now."
}

/** The plan's name and state, with what it costs and what comes next. */
export function CurrentPlan({
  account,
  features = false,
}: {
  account: Current
  /** Also lists what it includes, where no list of plans does. */
  features?: boolean
}) {
  const { plan, subscription } = account
  const price = subscription && priceText(subscription)
  return (
    <section
      aria-labelledby="current-plan"
      className="flex flex-wrap items-start justify-between gap-space-medium"
    >
      <div className="grid min-w-0 gap-space-xsmall">
        <h2
          id="current-plan"
          className="flex flex-wrap items-center gap-space-small text-base font-semibold"
        >
          {subscription
            ? (subscription.plan?.name ?? "Custom plan")
            : (plan?.name ?? "No plan")}
          {subscription ? (
            <SubscriptionBadge status={subscription.status} />
          ) : null}
        </h2>
        <p className="max-w-prose text-pretty text-muted-foreground">
          {standing(account)}
        </p>
        {features && plan?.features.length ? (
          <p className="max-w-prose text-pretty">{plan.features.join(" · ")}</p>
        ) : null}
      </div>
      {price ? (
        <p className="text-base font-medium tabular-nums">{price}</p>
      ) : null}
    </section>
  )
}

function PaymentDetails({
  stripe: { open, opening, problem },
}: {
  stripe: StripePages
}) {
  const { api } = useModule(contract)
  const button = (page: "payment_method" | "home", label: string) => (
    <Button
      variant="outline"
      disabled={opening !== null}
      onClick={() =>
        open({
          name: page,
          ask: () => api.openPortal({ page, returnTo: thisPage() }),
        })
      }
    >
      {opening === page ? "Opening Stripe…" : label}
    </Button>
  )
  return (
    <Section
      title="Payment details"
      description="Stripe keeps your payment method, billing address and receipts."
    >
      <div className="flex flex-wrap gap-space-small">
        {button("payment_method", "Change payment method")}
        {button("home", "Edit billing details")}
      </div>
      <Failure message={problem("payment_method", "home")} />
    </Section>
  )
}

function Cancel({
  subscription: { plan, periodEndsAt, cancelsAtOnce },
  after,
}: {
  subscription: Subscribed
  after: string
}) {
  const { q } = useModule(contract)
  const cancel = useMutation(q.cancelSubscription.mutationOptions())
  const name = plan?.name ?? "your plan"
  const lost =
    cancelsAtOnce || !periodEndsAt
      ? `${plan?.name ?? "Your plan"} isn’t paid for, so it ends right away. ${after}`
      : `You keep ${name} until ${formatDate(periodEndsAt)}. ${after}`
  return (
    <Section title="Cancel subscription" description={lost}>
      <ConfirmDialog
        trigger={<Button variant="destructive">Cancel subscription</Button>}
        title={`Cancel ${name}?`}
        description={`${lost} Nothing more is charged.`}
        confirmLabel="Cancel subscription"
        pendingLabel="Canceling…"
        dismissLabel={plan ? `Keep ${plan.name}` : "Keep plan"}
        onConfirm={() => cancel.mutateAsync({})}
      />
    </Section>
  )
}
