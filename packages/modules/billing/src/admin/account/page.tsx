import {
  AdminPage,
  PageTabs,
  useModule,
  useModuleSearch,
} from "@def9/admin-kit"
import { Loader } from "@def9/ui/components/loader"
import { CreditCardIcon, Invoice01Icon } from "@hugeicons/core-free-icons"
import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../../contract.ts"
import { TestMode } from "../parts.tsx"
import { Invoices } from "./invoices.tsx"
import { Notice } from "./notice.tsx"
import { CurrentPlan, PlanTab } from "./plan.tsx"
import { useReturnFromStripe, useStripePage } from "./stripe-page.ts"

/** What the open organization pays for, and where to change it. */
export default function BillingSettings() {
  const { q } = useModule(contract)
  const [{ tab }, change] = useModuleSearch<"tab">()
  const stripe = useStripePage()
  const checking = useReturnFromStripe()
  const queries = {
    account: q.getAccount.queryOptions({}),
    plans: q.listPlans.queryOptions({}),
  }
  usePrefetchQuery(queries.plans)
  const { data: account } = useSuspenseQuery(queries.account)
  const { data: plans } = useSuspenseQuery(queries.plans)
  const free = plans.find((plan) => plan.free)
  const after = free
    ? `After that, the ${free.name} plan applies.`
    : "After that, you have no plan."

  return (
    <AdminPage
      title="Billing"
      width="narrow"
      description="Your organization’s plan, payments and invoices."
      actions={<TestMode on={account.testMode} />}
    >
      {checking ? (
        <Loader label="Checking with Stripe…" />
      ) : !account.canManage ? (
        <>
          <CurrentPlan account={account} features />
          <p className="text-sm text-pretty text-muted-foreground">
            Someone who manages this organization’s billing can change the plan.
          </p>
        </>
      ) : (
        <>
          <Notice account={account} after={after} stripe={stripe} />
          <PageTabs
            label="Billing"
            orientation="horizontal"
            value={tab === "invoices" ? tab : "plan"}
            onValueChange={(next) =>
              void change({ tab: next === "plan" ? undefined : next })
            }
            tabs={[
              {
                value: "plan",
                label: "Plan",
                icon: CreditCardIcon,
                content: (
                  <PlanTab
                    account={account}
                    plans={plans}
                    after={after}
                    stripe={stripe}
                  />
                ),
              },
              {
                value: "invoices",
                label: "Invoices",
                icon: Invoice01Icon,
                content: (
                  <Suspense fallback={<Loader label="Loading invoices…" />}>
                    <Invoices stripe={stripe} />
                  </Suspense>
                ),
              },
            ]}
          />
        </>
      )}
    </AdminPage>
  )
}
