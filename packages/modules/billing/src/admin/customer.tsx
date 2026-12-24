import {
  AdminPage,
  AdminPageSkeleton,
  ConfirmDialog,
  useModule,
  useModuleParams,
  usePermission,
} from "@def9/admin-kit"
import {
  Alert,
  AlertAction,
  AlertDescription,
  AlertTitle,
} from "@def9/ui/components/alert"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { SkeletonButton, SkeletonText } from "@def9/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import {
  CreditCardIcon,
  Invoice01Icon,
  LinkSquare02Icon,
  RefreshIcon,
} from "@hugeicons/core-free-icons"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"
import type { z } from "zod"

import { formatMoney } from "../client/index.ts"
import { contract, permissions } from "../contract.ts"
import type { CustomerDetail } from "../contract/schemas.ts"
import { givesPlan } from "../plans.ts"
import { formatCount, formatDate, formatDateTime, priceText } from "./format.ts"
import { CustomerInvoices } from "./invoices.tsx"
import { AlertFailure, Facts, Failure, Section, TestMode } from "./parts.tsx"
import { PlanHeading } from "./plan-heading.tsx"
import {
  InvoicesSkeleton,
  InvoiceTableSkeleton,
  PlanHeadingSkeleton,
} from "./skeletons.tsx"
import { whyAtOnce } from "./status.tsx"

type Detail = z.output<typeof CustomerDetail>

/** One customer: what they pay for, what they paid, and how to help them. */
export default function CustomerPage() {
  return (
    <Suspense fallback={<CustomerSkeleton />}>
      <OneCustomer />
    </Suspense>
  )
}

const back = { to: "/customers", label: "Customers" }

function CustomerSkeleton() {
  const manage = usePermission(contract, permissions.customers.manage)
  return (
    <AdminPageSkeleton
      back={back}
      label="Loading the customer…"
      actions={
        <div className="flex flex-wrap items-center gap-space-small">
          {manage ? <SkeletonButton /> : null}
          <SkeletonButton className="w-32" />
        </div>
      }
      aside={
        <Facts
          title="Details"
          facts={["Plan now", "Email", "Type", "Added", "ID"].map((label) => ({
            label,
            value: <SkeletonText className="w-28" />,
          }))}
        />
      }
    >
      <PlanHeadingSkeleton />
      <Part title="Invoices">
        <InvoiceTableSkeleton />
      </Part>
    </AdminPageSkeleton>
  )
}

function OneCustomer() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const { data: customer } = useSuspenseQuery(
    q.getCustomer.queryOptions({ id })
  )
  const manage = usePermission(contract, permissions.customers.manage)
  const refresh = useMutation(q.refreshCustomer.mutationOptions())
  const { name, email, subscription, subscriptions, providerCustomerId } =
    customer
  const provider = customer.provider.name
  const open = subscription?.status === "canceled" ? null : subscription
  const past = subscriptions.filter(({ status }) => status === "canceled")

  return (
    <AdminPage
      back={back}
      title={name ?? email ?? id}
      actions={
        <div className="flex flex-wrap items-center gap-space-small">
          <TestMode on={customer.testMode} />
          {manage && providerCustomerId ? (
            <Button
              variant="outline"
              disabled={refresh.isPending}
              onClick={() => refresh.mutate({ id })}
            >
              <Icon icon={RefreshIcon} data-icon="inline-start" />
              {refresh.isPending ? `Reading ${provider}…` : "Refresh"}
            </Button>
          ) : null}
          {customer.providerUrl ? (
            <a
              href={customer.providerUrl}
              target="_blank"
              rel="noreferrer"
              className={buttonVariants({ variant: "outline" })}
            >
              Open in {provider}
              <Icon icon={LinkSquare02Icon} data-icon="inline-end" />
              <span className="sr-only">(opens a new tab)</span>
            </a>
          ) : null}
        </div>
      }
      aside={<Details customer={customer} />}
    >
      <Failure message={refresh.error?.message} />
      {open ? (
        <Current customer={customer} subscription={open} manage={manage} />
      ) : (
        <EmptyState
          layout="stacked"
          icon={CreditCardIcon}
          heading={
            <h2>
              {past.length
                ? "Their subscription has ended"
                : "No subscription yet"}
            </h2>
          }
        >
          {past.length
            ? "It shows here again if they come back."
            : "They opened the payment page, but never subscribed."}
        </EmptyState>
      )}
      <Part title="Invoices">
        <Suspense fallback={<InvoicesSkeleton />}>
          <CustomerInvoices
            customerId={id}
            empty={
              <EmptyState
                layout="stacked"
                icon={Invoice01Icon}
                heading={<h3>No invoices yet</h3>}
              >
                Each payment adds one.
              </EmptyState>
            }
          />
        </Suspense>
      </Part>
      {past.length ? (
        <Part title="Past subscriptions">
          <PastSubscriptions subscriptions={past} />
        </Part>
      ) : null}
      {open && manage ? <Cancel customer={customer} current={open} /> : null}
    </AdminPage>
  )
}

function Part({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section aria-label={title} className="grid gap-space-medium">
      <h2 className="text-sm font-semibold">{title}</h2>
      {children}
    </section>
  )
}

function Details({ customer }: { customer: Detail }) {
  const { type, email, providerCustomerId, syncedAt } = customer
  const code = (text: string) => (
    <span className="font-mono text-xs/5">{text}</span>
  )
  const limits = Object.entries(customer.limits)
  return (
    <>
      <Facts
        title="Details"
        facts={[
          { label: "Plan now", value: customer.plan?.name ?? "None" },
          ...(email ? [{ label: "Email", value: email }] : []),
          {
            label: "Type",
            value: type === "organization" ? "Organization" : "Person",
          },
          { label: "Added", value: formatDate(customer.createdAt) },
          { label: "ID", value: code(customer.id) },
          ...(providerCustomerId
            ? [
                {
                  label: `${customer.provider.name} ID`,
                  value: code(providerCustomerId),
                },
              ]
            : []),
          ...(syncedAt
            ? [
                {
                  label: `Read from ${customer.provider.name}`,
                  value: formatDateTime(syncedAt),
                },
              ]
            : []),
        ]}
      />
      {limits.length ? (
        <Facts
          title="Limits"
          code
          facts={limits.map(([name, limit]) => ({
            label: name,
            value: limit === null ? "No limit" : formatCount(limit),
          }))}
        />
      ) : null}
    </>
  )
}

/** What a failed payment means for the customer, as a title and a text. */
function lateness(
  payment: NonNullable<Detail["payment"]>,
  { status, plan }: NonNullable<Detail["subscription"]>,
  provider: string
) {
  const { amountDue: amount, currency, nextAttemptAt } = payment
  const due = formatMoney({ amount, currency })
  const name = plan?.name ?? "Their plan"
  if (status === "past_due") {
    const next = nextAttemptAt
      ? `${provider} tries again on ${formatDate(nextAttemptAt)}.`
      : `${provider} won’t try again by itself, but they can pay on their billing page.`
    return [`${due} is late`, `${next} ${name} still applies for now.`]
  }
  return status === "incomplete"
    ? [
        `The first payment of ${due} failed`,
        `${name} starts once they pay it on their billing page.`,
      ]
    : [
        `${due} was never paid`,
        `${provider} stopped trying. ${name} applies again once they pay it on their billing page.`,
      ]
}

function Current({
  customer: {
    id,
    unknownPrice,
    payment,
    provider: { name: provider },
  },
  subscription,
  manage,
}: {
  customer: Detail
  subscription: NonNullable<Detail["subscription"]>
  manage: boolean
}) {
  const { q } = useModule(contract)
  const resume = useMutation(q.resumeCustomer.mutationOptions())
  const { plan, status, endsAt } = subscription
  const [due, meaning] = payment
    ? lateness(payment, subscription, provider)
    : []
  return (
    <section aria-label="Subscription" className="grid gap-space-medium">
      <PlanHeading
        name={plan?.name ?? "Other price"}
        subscription={subscription}
      />
      {due ? (
        <Alert variant={status === "past_due" ? "warning" : "destructive"}>
          <AlertTitle>{due}</AlertTitle>
          <AlertDescription>{meaning}</AlertDescription>
        </Alert>
      ) : null}
      {unknownPrice ? (
        <Alert variant="warning">
          <AlertTitle>No plan in your config has this price</AlertTitle>
          <AlertDescription>
            They pay, but only get what people without a subscription get. Add
            the price to a plan, or move them to another price in {provider}.
          </AlertDescription>
        </Alert>
      ) : null}
      {status === "paused" ? (
        <Alert severity="info">
          <AlertTitle>{plan?.name ?? "Their plan"} is paused</AlertTitle>
          <AlertDescription>
            It doesn’t apply for now, and nothing is charged. To start it again,
            open the customer in {provider}.
          </AlertDescription>
        </Alert>
      ) : null}
      {endsAt ? (
        <Alert severity="info">
          <AlertTitle>Canceled, and runs until {formatDate(endsAt)}</AlertTitle>
          <AlertDescription>
            They aren’t charged again unless the subscription is kept.
          </AlertDescription>
          {manage ? (
            <AlertAction>
              <Button
                variant="outline"
                disabled={resume.isPending}
                onClick={() => resume.mutate({ id })}
              >
                {resume.isPending ? "Keeping…" : "Keep subscription"}
              </Button>
            </AlertAction>
          ) : null}
          <AlertFailure message={resume.error?.message} />
        </Alert>
      ) : null}
    </section>
  )
}

function PastSubscriptions({
  subscriptions,
}: {
  subscriptions: Detail["subscriptions"]
}) {
  return (
    <Table>
      <TableCaption className="sr-only">
        Subscriptions that ended, the latest first
      </TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Plan</TableHead>
          <TableHead className="text-right">Price</TableHead>
          <TableHead className="hidden text-right sm:table-cell">
            Started
          </TableHead>
          <TableHead className="text-right">Ended</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {subscriptions.map((subscription) => (
          <TableRow key={subscription.id}>
            <TableCell>{subscription.plan?.name ?? "Other price"}</TableCell>
            <TableCell className="text-right tabular-nums">
              {priceText(subscription)}
            </TableCell>
            <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
              {formatDate(subscription.startedAt)}
            </TableCell>
            <TableCell className="text-right text-muted-foreground tabular-nums">
              {subscription.endedAt
                ? formatDate(subscription.endedAt)
                : "Never started"}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

function Cancel({
  customer: { id, name, email, provider },
  current: { plan, status, periodEndsAt, endsAt, cancelsAtOnce },
}: {
  customer: Detail
  current: NonNullable<Detail["subscription"]>
}) {
  const { q } = useModule(contract)
  const cancel = useMutation(q.cancelCustomer.mutationOptions())
  const who = name ?? email ?? id
  const what = plan?.name ?? "what they pay for"
  const later =
    cancelsAtOnce || endsAt || !periodEndsAt ? null : formatDate(periodEndsAt)
  return (
    <Section
      title="Cancel subscription"
      description={
        cancelsAtOnce
          ? `${whyAtOnce(status)}, so it can only end right away.`
          : `Canceling gives no refund. To give one, open the customer in ${provider.name}.`
      }
    >
      <div className="flex flex-wrap gap-space-small">
        {later ? (
          <ConfirmDialog
            trigger={
              <Button variant="destructive">Cancel at period end</Button>
            }
            title={`Cancel ${who} on ${later}?`}
            description={`They keep ${what} until then, and aren’t charged again.`}
            confirmLabel="Cancel at period end"
            pendingLabel="Canceling…"
            dismissLabel="Keep subscription"
            onConfirm={() => cancel.mutateAsync({ id, when: "period_end" })}
          />
        ) : null}
        <ConfirmDialog
          trigger={<Button variant="destructive">Cancel now</Button>}
          title={`Cancel ${who} now?`}
          description={
            givesPlan(status)
              ? `They lose ${what} right away, without a refund. This can’t be undone.`
              : "Their subscription ends right away. This can’t be undone."
          }
          confirmLabel="Cancel now"
          pendingLabel="Canceling…"
          dismissLabel="Keep subscription"
          onConfirm={() => cancel.mutateAsync({ id, when: "now" })}
        />
      </div>
    </Section>
  )
}
