import {
  AdminPage,
  AdminPageSkeleton,
  ModuleLink,
  useModule,
} from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { SkeletonText } from "@def9/ui/components/skeleton"
import {
  Alert02Icon,
  CreditCardIcon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"

import { formatMoney } from "../client/index.ts"
import { contract } from "../contract.ts"
import { attention, type Overview as OverviewData } from "./attention.ts"
import { CustomerTable } from "./customer-table.tsx"
import { formatCount } from "./format.ts"
import { Facts, linkStyle, TestMode } from "./parts.tsx"
import { CustomerTableSkeleton } from "./skeletons.tsx"
import { subscriptionStatuses } from "./status.tsx"

/** What needs work, who joined lately, and how billing is going. */
export default function BillingOverview() {
  return (
    <Suspense fallback={<OverviewSkeleton />}>
      <Overview />
    </Suspense>
  )
}

const title = "Billing overview"

function OverviewSkeleton() {
  const count = <SkeletonText className="w-6" />
  return (
    <AdminPageSkeleton
      title={title}
      label="Loading billing…"
      aside={
        <>
          <Revenue monthly={<SkeletonText className="w-16" />} />
          <Facts
            title="Subscriptions"
            facts={[
              { label: "Active", value: count },
              { label: "Trial", value: count },
            ]}
          />
        </>
      }
    >
      <section className="grid gap-space-medium">
        <h2 className="text-sm font-semibold">Needs attention</h2>
        <p className="text-sm">
          <SkeletonText className="w-64 sm:w-96" />
        </p>
      </section>
      <section className="grid gap-space-medium">
        <h2 className="text-sm font-semibold">Newest customers</h2>
        <CustomerTableSkeleton />
      </section>
    </AdminPageSkeleton>
  )
}

function Overview() {
  const { q } = useModule(contract)
  const queries = {
    overview: q.getOverview.queryOptions({}),
    setup: q.getSetup.queryOptions({}),
    customers: q.listCustomers.queryOptions({ limit: 5 }),
  }
  usePrefetchQuery(queries.setup)
  usePrefetchQuery(queries.customers)
  const { data: overview } = useSuspenseQuery(queries.overview)
  const { data: setup } = useSuspenseQuery(queries.setup)
  const { data: customers } = useSuspenseQuery(queries.customers)

  const provider = setup.provider.name

  if (setup.key === "missing" && !customers.data.length) {
    return (
      <AdminPage title={title}>
        <EmptyState
          layout="page"
          icon={CreditCardIcon}
          heading={<h2>Nobody can pay yet</h2>}
          actions={
            <>
              <ModuleLink
                to="/connection"
                className={buttonVariants({ size: "lg" })}
              >
                Connect {provider}
              </ModuleLink>
              <ModuleLink
                to="/plans"
                className={buttonVariants({ size: "lg", variant: "outline" })}
              >
                See your plans
              </ModuleLink>
            </>
          }
        >
          Connect a {provider} account to sell the plans in your config. A test
          key is enough to try it.
        </EmptyState>
      </AdminPage>
    )
  }

  const problems = attention(overview, setup)
  return (
    <AdminPage
      title={title}
      actions={<TestMode on={overview.testMode} />}
      aside={<Figures overview={overview} />}
    >
      <section aria-labelledby="attention" className="grid gap-space-medium">
        <h2 id="attention" className="text-sm font-semibold">
          Needs attention
        </h2>
        {problems.length ? (
          <ul className="divide-y border-y">
            {problems.map(({ text, link, ...target }) => (
              <li
                key={text}
                className="flex flex-wrap items-start gap-x-space-medium gap-y-space-xsmall py-space-small text-[0.8125rem]/5"
              >
                <Icon
                  icon={Alert02Icon}
                  className="h-5 w-4 shrink-0 text-warning"
                />
                <span className="min-w-0 flex-1 basis-48 text-pretty">
                  {text}
                </span>
                <ModuleLink
                  {...target}
                  aria-label={`${link}: ${text}`}
                  className={linkStyle}
                >
                  {link}
                </ModuleLink>
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-muted-foreground">
            Nothing right now. Late payments and setup problems show here.
          </p>
        )}
      </section>
      <section aria-labelledby="newest" className="grid gap-space-medium">
        <div className="flex items-baseline justify-between gap-space-medium">
          <h2 id="newest" className="text-sm font-semibold">
            Newest customers
          </h2>
          {customers.data.length ? (
            <ModuleLink
              to="/customers"
              className={`text-[0.8125rem] ${linkStyle}`}
            >
              See all
            </ModuleLink>
          ) : null}
        </div>
        {customers.data.length ? (
          <CustomerTable
            caption="The newest customers"
            customers={customers.data}
          />
        ) : (
          <EmptyState
            layout="stacked"
            icon={UserMultiple02Icon}
            heading={<h3>No customers yet</h3>}
          >
            Someone shows here once they open the payment page.
          </EmptyState>
        )}
      </section>
    </AdminPage>
  )
}

function Revenue({ monthly }: { monthly: ReactNode }) {
  return (
    <div className="grid gap-space-small">
      <Facts
        title="Revenue"
        facts={[{ label: "Each month", value: monthly }]}
      />
      <p className="text-xs/5 text-pretty text-muted-foreground">
        From active and past due subscriptions. A yearly price counts for a
        twelfth. Trials, discounts and tax are left out.
      </p>
    </div>
  )
}

function Figures({ overview }: { overview: OverviewData }) {
  const { revenue, subscriptions, ending, plans } = overview
  const statuses = subscriptionStatuses.flatMap(({ value, label }) => {
    if (value === "canceled") return []
    const count = subscriptions[value]
    // The usual ones always show, and the rest once there are any.
    return count || value === "active" || value === "trialing"
      ? [{ label, value: formatCount(count) }]
      : []
  })
  return (
    <>
      <Revenue
        monthly={
          revenue.length
            ? revenue.map(({ currency, monthly }) => (
                <span key={currency} className="block">
                  {formatMoney({ amount: monthly, currency })}
                </span>
              ))
            : "None yet"
        }
      />
      <Facts
        title="Subscriptions"
        facts={[
          ...statuses,
          ...(ending
            ? [{ label: "Set to end", value: formatCount(ending) }]
            : []),
        ]}
      />
      {plans.length ? (
        <Facts
          title="By plan"
          facts={plans.map(({ plan, subscriptions }) => ({
            label: plan?.name ?? "Other prices",
            value: formatCount(subscriptions),
          }))}
        />
      ) : null}
    </>
  )
}
