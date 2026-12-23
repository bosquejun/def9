import { AdminPage, useModule, useModuleSearch } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Loader } from "@def9/ui/components/loader"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { useStripePage } from "./account/stripe-page.ts"
import { InvoiceTable } from "./invoice-table.tsx"
import { ShowMore, StatusFilter } from "./parts.tsx"
import { invoiceStatuses } from "./status.tsx"

type Status = (typeof invoiceStatuses)[number]["value"]

/** Every customer's invoices. */
export default function AllInvoices() {
  const [{ status }, change] = useModuleSearch<"status">()
  const chosen = invoiceStatuses.find(({ value }) => value === status)
  return (
    <AdminPage
      title="Invoices"
      description="What every customer was billed, the newest first."
    >
      <StatusFilter
        statuses={invoiceStatuses}
        value={chosen?.value}
        onChange={(status) => void change({ status })}
      />
      <Suspense fallback={<Loader label="Loading invoices…" />}>
        <CustomerInvoices
          status={chosen?.value}
          empty={
            chosen
              ? "No invoice has this status."
              : "No invoices yet. Each payment adds one."
          }
          customers
        />
      </Suspense>
    </AdminPage>
  )
}

/** One customer's invoices, or everyone's, each with a link to view it. */
export function CustomerInvoices({
  status,
  customerId,
  empty,
  customers = false,
}: {
  status?: Status
  customerId?: string
  empty: string
  customers?: boolean
}) {
  const { api, q } = useModule(contract)
  const { open, opening, problem } = useStripePage()
  const list = useSuspenseInfiniteQuery(
    q.listCustomerInvoices.infiniteQueryOptions({
      limit: customerId ? 10 : 25,
      status,
      customerId,
    })
  )
  const invoices = list.data.pages.flatMap((page) => page.data)
  if (!invoices.length) return <EmptyState>{empty}</EmptyState>
  return (
    <div className="grid gap-space-medium">
      <InvoiceTable
        caption="Invoices, the newest first"
        invoices={invoices}
        customers={customers}
        actions={({ id }, name) => (
          <Button
            variant="outline"
            size="sm"
            disabled={opening !== null}
            aria-label={`View ${name}`}
            onClick={() =>
              open({ name: id, ask: () => api.getCustomerInvoice({ id }) })
            }
          >
            {opening === id ? "Opening…" : "View"}
          </Button>
        )}
        problem={({ id }) => problem(id)}
      />
      <ShowMore list={list} />
    </div>
  )
}
