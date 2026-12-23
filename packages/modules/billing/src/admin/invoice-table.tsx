import { ModuleLink } from "@def9/admin-kit"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { Fragment, type ReactNode } from "react"
import type { z } from "zod"

import { formatMoney } from "../client/index.ts"
import type { CustomerInvoice, Invoice } from "../contract/schemas.ts"
import { formatDate } from "./format.ts"
import { Failure } from "./parts.tsx"
import { InvoiceBadge } from "./status.tsx"

type Row = z.output<typeof Invoice> &
  Partial<Pick<z.output<typeof CustomerInvoice>, "customer">>

/** Invoices as rows. Shows who each is for when the rows say so. */
export function InvoiceTable({
  caption,
  invoices,
  customers = false,
  actions,
  problem,
}: {
  caption: string
  invoices: readonly Row[]
  /** Whether to say whose invoice it is. */
  customers?: boolean
  /** A row's buttons. `name` is how they tell which row they act on. */
  actions: (invoice: Row, name: string) => ReactNode
  /** Why a row's last action failed, to say so right under the row. */
  problem: (invoice: Row) => string | undefined
}) {
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <TableHeader>
        <TableRow className="hover:bg-transparent">
          <TableHead>Invoice</TableHead>
          {customers ? (
            <TableHead className="hidden sm:table-cell">Customer</TableHead>
          ) : null}
          <TableHead className="hidden sm:table-cell">Status</TableHead>
          <TableHead className="hidden text-right sm:table-cell">
            Date
          </TableHead>
          <TableHead className="text-right">Total</TableHead>
          <TableHead className="sm:w-28">
            <span className="sr-only">Actions</span>
          </TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {invoices.map((invoice) => {
          const { id, number, customer, issuedAt } = invoice
          const name = `invoice ${number ?? `of ${formatDate(issuedAt)}`}`
          const failure = problem(invoice)
          return (
            <Fragment key={id}>
              <TableRow>
                {/* As narrow as the other columns leave it. */}
                <TableCell className="w-full max-w-0 whitespace-normal tabular-nums sm:w-auto sm:max-w-none sm:whitespace-nowrap">
                  <span className="font-medium wrap-anywhere">
                    {number ?? "No number"}
                  </span>
                  {customers && customer ? (
                    <span className="block truncate sm:hidden">
                      <CustomerLink customer={customer} />
                    </span>
                  ) : null}
                  <span className="block text-muted-foreground sm:hidden">
                    {formatDate(issuedAt)}
                  </span>
                </TableCell>
                {customers ? (
                  <TableCell className="hidden max-w-64 truncate sm:table-cell">
                    {customer ? <CustomerLink customer={customer} /> : null}
                  </TableCell>
                ) : null}
                <TableCell className="hidden sm:table-cell">
                  <InvoiceBadge {...invoice} />
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {formatDate(issuedAt)}
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatMoney(
                    { amount: invoice.total, currency: invoice.currency },
                    { decimals: true }
                  )}
                  {/* On a phone, the state goes with the amount. */}
                  <span className="mt-space-xsmall block sm:hidden">
                    <InvoiceBadge {...invoice} />
                  </span>
                </TableCell>
                <TableCell className="text-right">
                  {actions(invoice, name)}
                </TableCell>
              </TableRow>
              {failure ? (
                <TableRow className="hover:bg-transparent">
                  <TableCell
                    colSpan={customers ? 6 : 5}
                    className="whitespace-normal"
                  >
                    <Failure message={failure} />
                  </TableCell>
                </TableRow>
              ) : null}
            </Fragment>
          )
        })}
      </TableBody>
    </Table>
  )
}

export function CustomerLink({
  customer: { id, name, email },
}: {
  customer: { id: string; name: string | null; email: string | null }
}) {
  return (
    <ModuleLink
      to="/customers/$id"
      params={{ id }}
      className="font-medium underline-offset-4 hover:underline"
    >
      {name ?? email ?? id}
    </ModuleLink>
  )
}
