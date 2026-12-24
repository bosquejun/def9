import {
  AdminPage,
  AdminPageSkeleton,
  PageTabs,
  useModule,
  useModuleSearch,
  usePermission,
} from "@def9/admin-kit"
import { Loader } from "@def9/ui/components/loader"
import { SkeletonButton, SkeletonText } from "@def9/ui/components/skeleton"
import { CreditCardIcon, Invoice01Icon } from "@hugeicons/core-free-icons"
import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"
import type { z } from "zod"

import { contract, permissions } from "../../contract.ts"
import type { Account, Plan } from "../../contract/schemas.ts"
import { givesPlan } from "../../plans.ts"
import { TestMode } from "../parts.tsx"
import {
  InvoicesSkeleton,
  InvoiceTableSkeleton,
  PlanHeadingSkeleton,
} from "../skeletons.tsx"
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
  return (
    <Suspense fallback={<BillingSkeleton />}>
      <Billing />
    </Suspense>
  )
}

const layout = {
  title: "Billing",
  width: "narrow",
  description: "Your organization’s plan, payments and invoices.",
} as const

const tabs = {
  plan: { value: "plan", label: "Plan", icon: CreditCardIcon },
  invoices: { value: "invoices", label: "Invoices", icon: Invoice01Icon },
}

/** The tab in the address, or the plan. */
const openTab = (tab: string | undefined) => (tab === "invoices" ? tab : "plan")

function BillingSkeleton() {
  const [{ tab }] = useModuleSearch<"tab">()
  const manage = usePermission(
    contract,
    permissions.subscription.manage,
    "current"
  )
  return (
    <AdminPageSkeleton {...layout} label="Loading billing…">
      {manage ? (
        <PageTabs
          label="Billing"
          orientation="horizontal"
          value={openTab(tab)}
          tabs={[
            {
              ...tabs.plan,
              content: (
                <>
                  <PlanHeadingSkeleton />
                  <PlansSkeleton />
                </>
              ),
            },
            { ...tabs.invoices, content: <InvoiceTableSkeleton download /> },
          ]}
        />
      ) : (
        <PlanHeadingSkeleton />
      )}
    </AdminPageSkeleton>
  )
}

function PlansSkeleton() {
  return (
    <section className="grid gap-space-medium border-t pt-space-xlarge">
      <div className="flex flex-wrap items-end justify-between gap-space-medium">
        <div className="grid gap-space-xsmall">
          <h2 className="text-sm font-semibold">Plans</h2>
          <p>
            <SkeletonText className="w-80" />
          </p>
        </div>
        <SkeletonButton className="w-32" />
      </div>
      <ul className="divide-y border-t">
        {["w-12", "w-10", "w-16"].map((width) => (
          <li
            key={width}
            className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-space-large gap-y-space-small py-space-medium sm:grid-cols-[minmax(0,1fr)_9rem_9rem]"
          >
            <div className="col-span-full grid min-w-0 content-start gap-space-xsmall sm:col-span-1">
              <p>
                <SkeletonText className={width} />
              </p>
              <p>
                <SkeletonText className="w-56" />
              </p>
              <p>
                <SkeletonText className="w-64" />
              </p>
            </div>
            <p className="sm:text-right">
              <SkeletonText className="w-20" />
            </p>
            <div className="justify-self-end">
              <SkeletonButton />
            </div>
            {/* The row keeps this place for what went wrong. */}
            <div className="col-span-full" />
          </li>
        ))}
      </ul>
    </section>
  )
}

function Billing() {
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
    <AdminPage {...layout} actions={<TestMode on={account.testMode} />}>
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
            value={openTab(tab)}
            onValueChange={(next) =>
              void change({ tab: next === "plan" ? undefined : next })
            }
            tabs={[
              {
                ...tabs.plan,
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
                ...tabs.invoices,
                content: (
                  <Suspense fallback={<InvoicesSkeleton download />}>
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
