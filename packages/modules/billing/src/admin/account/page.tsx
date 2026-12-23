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
import type { z } from "zod"

import { contract } from "../../contract.ts"
import type { Account, Plan } from "../../contract/schemas.ts"
import { givesPlan } from "../../plans.ts"
import { TestMode } from "../parts.tsx"
import { Invoices } from "./invoices.tsx"
import { Notice } from "./notice.tsx"
import { CurrentPlan, PlanTab } from "./plan.tsx"
import { useReturnToBilling, useProviderPage } from "./provider-page.ts"

/** What applies once the subscription is over, as a sentence. */
function afterwards(
  { subscription }: z.output<typeof Account>,
  free: z.output<typeof Plan> | undefined
) {
  if (subscription && !givesPlan(subscription.status)) {
    return free
      ? `You stay on the ${free.name} plan.`
      : "You have no plan until you subscribe again."
  }
  return free
    ? `After that, the ${free.name} plan applies.`
    : "After that, you have no plan."
}

/** What the open organization pays for, and where to change it. */
export default function BillingSettings() {
  const { q } = useModule(contract)
  const [{ tab }, change] = useModuleSearch<"tab">()
  const page = useProviderPage()
  const checking = useReturnToBilling()
  const queries = {
    account: q.getAccount.queryOptions({}),
    plans: q.listPlans.queryOptions({}),
  }
  usePrefetchQuery(queries.plans)
  const { data: account } = useSuspenseQuery(queries.account)
  const { data: plans } = useSuspenseQuery(queries.plans)
  const pages = { ...page, provider: account.provider.name }
  const after = afterwards(
    account,
    plans.find((plan) => plan.free)
  )

  return (
    <AdminPage
      title="Billing"
      width="narrow"
      description="Your organization’s plan, payments and invoices."
      actions={<TestMode on={account.testMode} />}
    >
      {checking ? (
        <Loader label={`Checking with ${account.provider.name}…`} />
      ) : !account.canManage ? (
        <>
          <CurrentPlan account={account} features />
          <p className="text-sm text-pretty text-muted-foreground">
            Someone who manages this organization’s billing can change the plan.
          </p>
        </>
      ) : (
        <>
          <Notice account={account} after={after} pages={pages} />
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
                    pages={pages}
                  />
                ),
              },
              {
                value: "invoices",
                label: "Invoices",
                icon: Invoice01Icon,
                content: (
                  <Suspense fallback={<Loader label="Loading invoices…" />}>
                    <Invoices pages={pages} />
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
