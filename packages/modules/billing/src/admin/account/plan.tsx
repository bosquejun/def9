import { ConfirmDialog, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { useMutation } from "@tanstack/react-query"
import type { z } from "zod"

import { contract } from "../../contract.ts"
import type { Account, Plan } from "../../contract/schemas.ts"
import { givesPlan } from "../../plans.ts"
import { formatDate } from "../format.ts"
import { Failure, Section } from "../parts.tsx"
import { PlanHeading } from "../plan-heading.tsx"
import { whyAtOnce } from "../status.tsx"
import { PlanChoice } from "./plans.tsx"
import { thisPage, type ProviderPages } from "./provider-page.ts"

type Current = z.output<typeof Account>
type Subscribed = NonNullable<Current["subscription"]>

/** What is paid for now, what else there is, and the ways to change it. */
export function PlanTab({
  account,
  plans,
  after,
  pages,
}: {
  account: Current
  plans: z.output<typeof Plan>[]
  after: string
  pages: ProviderPages
}) {
  const { subscription, canPay } = account
  return (
    <>
      <CurrentPlan account={account} />
      <PlanChoice account={account} plans={plans} pages={pages} />
      {subscription && canPay ? (
        <>
          <PaymentDetails pages={pages} />
          {subscription.endsAt ? null : (
            <Cancel subscription={subscription} after={after} />
          )}
        </>
      ) : null}
    </>
  )
}

/** What the plan's state means for the people who use it, if that's news. */
function standing({ plan, subscription, ended, canManage }: Current) {
  if (subscription) {
    const { status } = subscription
    if (status === "past_due") return "You keep it for now."
    if (givesPlan(status)) return null
    return plan
      ? `For now, the ${plan.name} plan applies.`
      : "It doesn’t apply for now."
  }
  if (ended) {
    const over = `${ended.plan?.name ?? "Your plan"} ended on ${formatDate(ended.endedAt)}`
    return plan ? `${over}, so the ${plan.name} plan applies now.` : `${over}.`
  }
  if (plan) return "There’s nothing to pay."
  return canManage ? "Choose a plan to get started." : null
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
  const meaning = standing(account)
  return (
    <section aria-labelledby="current-plan">
      <PlanHeading
        id="current-plan"
        name={
          subscription
            ? (subscription.plan?.name ?? "Custom plan")
            : (plan?.name ?? "No plan")
        }
        subscription={subscription}
      >
        {meaning ? (
          <p className="max-w-prose text-pretty text-muted-foreground">
            {meaning}
          </p>
        ) : null}
        {features && plan?.features.length ? (
          <p className="max-w-prose text-pretty">{plan.features.join(" · ")}</p>
        ) : null}
      </PlanHeading>
    </section>
  )
}

function PaymentDetails({
  pages: { open, opening, problem, provider },
}: {
  pages: ProviderPages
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
      {opening === page ? `Opening ${provider}…` : label}
    </Button>
  )
  return (
    <Section
      title="Payment details"
      description={`${provider} keeps your payment method, billing address and receipts.`}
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
  subscription: { plan, status, periodEndsAt, cancelsAtOnce },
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
      ? `${whyAtOnce(status)}, so it ends right away. ${after}`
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
