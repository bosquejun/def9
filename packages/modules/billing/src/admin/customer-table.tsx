import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import type { z } from "zod"

import type { Customer } from "../contract/schemas.ts"
import { formatDate, priceText } from "./format.ts"
import { CustomerLink } from "./invoice-table.tsx"
import { nextStep, SubscriptionBadge } from "./status.tsx"

type Row = z.output<typeof Customer>

/** Customers as rows: their plan, its state, and what comes next. */
export function CustomerTable({
  caption,
  customers,
  details = false,
}: {
  caption: string
  customers: readonly Row[]
  /** Adds what they pay and what comes next, for a page of its own. */
  details?: boolean
}) {
  return (
    <Table>
      <TableCaption className="sr-only">{caption}</TableCaption>
      <CustomerColumns details={details} />
      <TableBody>
        {customers.map((customer) => (
          <CustomerRow
            key={customer.id}
            customer={customer}
            details={details}
          />
        ))}
      </TableBody>
    </Table>
  )
}

/** The table's columns, which its skeleton shares. */
export function CustomerColumns({ details }: { details: boolean }) {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Customer</TableHead>
        <TableHead className="hidden sm:table-cell">Plan</TableHead>
        <TableHead>Status</TableHead>
        {details ? (
          <>
            <TableHead className="hidden text-right md:table-cell">
              Price
            </TableHead>
            <TableHead className="hidden text-right lg:table-cell">
              Next
            </TableHead>
          </>
        ) : null}
        <TableHead className="hidden text-right sm:table-cell">Added</TableHead>
      </TableRow>
    </TableHeader>
  )
}

function CustomerRow({
  customer,
  details,
}: {
  customer: Row
  details: boolean
}) {
  const { name, email, subscription } = customer
  const open = subscription?.status === "canceled" ? null : subscription
  const plan =
    open && !open.plan ? (
      <span className="text-warning">Other price</span>
    ) : (
      ((open ?? customer).plan?.name ?? "None")
    )
  return (
    <TableRow>
      {/* As narrow as the other columns leave it. */}
      <TableCell className="w-full max-w-0 sm:w-auto sm:max-w-72">
        <span className="block truncate">
          <CustomerLink customer={customer} />
        </span>
        {name && email ? (
          <span className="hidden truncate text-muted-foreground sm:block">
            {email}
          </span>
        ) : null}
        <span className="block text-muted-foreground sm:hidden">{plan}</span>
      </TableCell>
      <TableCell className="hidden sm:table-cell">{plan}</TableCell>
      <TableCell>
        {subscription ? (
          <SubscriptionBadge status={subscription.status} />
        ) : (
          <span className="text-muted-foreground">Not subscribed</span>
        )}
      </TableCell>
      {details ? (
        <>
          <TableCell className="hidden text-right tabular-nums md:table-cell">
            {open ? priceText(open) : null}
          </TableCell>
          <TableCell className="hidden text-right text-muted-foreground tabular-nums lg:table-cell">
            {open ? nextStep(open) : null}
          </TableCell>
        </>
      ) : null}
      <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
        {formatDate(customer.createdAt)}
      </TableCell>
    </TableRow>
  )
}
