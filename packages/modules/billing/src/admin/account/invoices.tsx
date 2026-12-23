import { useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { Download01Icon, Invoice01Icon } from "@hugeicons/core-free-icons"
import { useMutation, useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import { InvoiceTable } from "../invoice-table.tsx"
import { ShowMore } from "../parts.tsx"
import type { ProviderPages } from "./provider-page.ts"

/** Everything that was billed, the newest first, to view, pay or download. */
export function Invoices({
  pages: { open, opening, problem },
}: {
  pages: ProviderPages
}) {
  const { api, q } = useModule(contract)
  const list = useSuspenseInfiniteQuery(
    // A year of monthly invoices.
    q.listInvoices.infiniteQueryOptions({ limit: 12 })
  )
  const invoices = list.data.pages.flatMap((page) => page.data)
  const download = useMutation({
    async mutationFn({ id }: { id: string }) {
      const { data } = await api.getInvoice({ id })
      if (data.pdf) return data.pdf
      throw new Error("There is no PDF of this invoice.")
    },
    onSuccess: (pdf) => window.location.assign(pdf),
  })

  if (!invoices.length) {
    return (
      <EmptyState
        layout="stacked"
        icon={Invoice01Icon}
        heading={<h3>No invoices yet</h3>}
      >
        Each payment adds one here, to view or download for your records.
      </EmptyState>
    )
  }
  return (
    <div className="grid gap-space-medium">
      <InvoiceTable
        caption="Your invoices, the newest first"
        invoices={invoices}
        actions={({ id, status }, name) => (
          <span className="inline-flex gap-space-xsmall">
            <Button
              variant="outline"
              size="sm"
              disabled={opening !== null}
              aria-label={`${status === "open" ? "Pay" : "View"} ${name}`}
              onClick={() =>
                open({ name: id, ask: () => api.getInvoice({ id }) })
              }
            >
              {opening === id ? "Opening…" : status === "open" ? "Pay" : "View"}
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              disabled={download.isPending}
              aria-label={`Download ${name} as a PDF`}
              onClick={() => download.mutate({ id })}
            >
              <Icon icon={Download01Icon} />
            </Button>
          </span>
        )}
        problem={({ id }) =>
          problem(id) ??
          (download.variables?.id === id ? download.error?.message : undefined)
        }
      />
      <ShowMore list={list} />
    </div>
  )
}
