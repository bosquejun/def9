import { ModuleLink, useModule, usePermission } from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { useMutation } from "@tanstack/react-query"
import type { z } from "zod"

import { formatMoney } from "../../client/index.ts"
import { contract, permissions } from "../../contract.ts"
import type { Account } from "../../contract/schemas.ts"
import { formatDate } from "../format.ts"
import { AlertFailure } from "../parts.tsx"
import { thisPage, type ProviderPages } from "./provider-page.ts"

type Current = z.output<typeof Account>
type Status = NonNullable<Current["subscription"]>["status"]

/**
 * The one thing to know before anything else: money is due, the plan ends, or
 * nobody can pay yet. Most of the time there is nothing to say.
 */
export function Notice({
  account,
  after,
  pages,
}: {
  account: Current
  /** What applies once the subscription ends, as a sentence. */
  after: string
  pages: ProviderPages
}) {
  const { subscription, payment, canPay } = account
  if (!canPay) return <NotSetUp provider={pages.provider} />
  if (!subscription) return null
  const plan = subscription.plan?.name ?? "Your plan"
  if (payment) {
    return (
      <PaymentDue
        payment={payment}
        status={subscription.status}
        plan={plan}
        pages={pages}
      />
    )
  }
  if (subscription.status === "paused") {
    return (
      <Alert severity="info">
        <AlertTitle>{plan} is paused</AlertTitle>
        <AlertDescription>
          It doesn’t apply for now, and nothing is charged. Whoever runs this
          app can start it again.
        </AlertDescription>
      </Alert>
    )
  }
  if (subscription.endsAt) {
    return <Ending plan={plan} endsAt={subscription.endsAt} after={after} />
  }
  return null
}

function PaymentDue({
  payment,
  status,
  plan,
  pages: { open, opening, problem, provider },
}: {
  payment: NonNullable<Current["payment"]>
  status: Status
  plan: string
  pages: ProviderPages
}) {
  const { api } = useModule(contract)
  const { invoiceId, nextAttemptAt } = payment
  const amount = formatMoney({
    amount: payment.amountDue,
    currency: payment.currency,
  })
  const late = status === "past_due"
  const [title, text] = late
    ? [
        "Your last payment failed",
        nextAttemptAt
          ? `${amount} is due for ${plan}. ${provider} tries again on ${formatDate(nextAttemptAt)}, or you can pay now.`
          : `${amount} is due for ${plan}. Pay it to keep your plan.`,
      ]
    : status === "incomplete"
      ? [
          `${plan} hasn’t started yet`,
          `The first payment of ${amount} didn’t go through. Pay it to start your plan.`,
        ]
      : [
          `${plan} is on hold`,
          `${amount} is due. Pay it to use your plan again.`,
        ]
  return (
    <Alert variant={late ? "warning" : "destructive"}>
      <AlertTitle>{title}</AlertTitle>
      <AlertDescription>{text}</AlertDescription>
      <AlertAction className="flex flex-wrap gap-space-small">
        <Button
          disabled={opening !== null}
          onClick={() =>
            open({
              name: "pay",
              ask: () => api.getInvoice({ id: invoiceId }),
            })
          }
        >
          {opening === "pay" ? `Opening ${provider}…` : `Pay ${amount}`}
        </Button>
        <Button
          variant="outline"
          disabled={opening !== null}
          onClick={() =>
            open({
              name: "due-method",
              ask: () =>
                api.openPortal({
                  page: "payment_method",
                  returnTo: thisPage(),
                }),
            })
          }
        >
          {opening === "due-method"
            ? `Opening ${provider}…`
            : "Change payment method"}
        </Button>
      </AlertAction>
      <AlertFailure message={problem("pay", "due-method")} />
    </Alert>
  )
}

function Ending({
  plan,
  endsAt,
  after,
}: {
  plan: string
  endsAt: string
  after: string
}) {
  const { q } = useModule(contract)
  const resume = useMutation(q.resumeSubscription.mutationOptions())
  return (
    <Alert severity="info">
      <AlertTitle>
        {plan} ends on {formatDate(endsAt)}
      </AlertTitle>
      <AlertDescription>{after} Nothing more is charged.</AlertDescription>
      <AlertAction>
        <Button
          variant="outline"
          disabled={resume.isPending}
          onClick={() => resume.mutate({})}
        >
          {resume.isPending ? "Keeping…" : `Keep ${plan}`}
        </Button>
      </AlertAction>
      <AlertFailure message={resume.error?.message} />
    </Alert>
  )
}

function NotSetUp({ provider }: { provider: string }) {
  const canConnect = usePermission(contract, permissions.customers.read)
  return (
    <Alert severity={canConnect ? "warning" : "info"}>
      <AlertTitle>Nobody can pay at the moment</AlertTitle>
      <AlertDescription>
        {canConnect
          ? `The app has no ${provider} key. Connect a ${provider} account to sell the plans in your config.`
          : "This app doesn’t take payments right now, so your plan stays as it is."}
      </AlertDescription>
      {canConnect ? (
        <AlertAction>
          <ModuleLink
            to="/connection"
            area="pages"
            className={buttonVariants({ variant: "outline" })}
          >
            Connect {provider}
          </ModuleLink>
        </AlertAction>
      ) : null}
    </Alert>
  )
}
