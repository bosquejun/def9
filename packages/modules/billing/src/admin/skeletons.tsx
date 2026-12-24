import {
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableRow,
} from "@def9/ui/components/table"

import { CustomerColumns } from "./customer-table.tsx"
import { EventColumns } from "./events.tsx"
import { InvoiceColumns } from "./invoice-table.tsx"

/** Stands in for a badge, such as a status. */
export function SkeletonBadge() {
  return <SkeletonText className="h-5 w-16 rounded-full" />
}

/** Stands in for a `CustomerTable`. */
export function CustomerTableSkeleton({
  details = false,
}: {
  details?: boolean
}) {
  return (
    <Table>
      <CustomerColumns details={details} />
      <TableBody>
        {["w-32", "w-44", "w-28", "w-40", "w-36"].map((width) => (
          <TableRow key={width}>
            <TableCell>
              <span className="block">
                <SkeletonText className={width} />
              </span>
              <span className="block">
                <SkeletonText className="w-24 sm:w-48" />
              </span>
            </TableCell>
            <TableCell className="hidden sm:table-cell">
              <SkeletonText className="w-12" />
            </TableCell>
            <TableCell>
              <SkeletonBadge />
            </TableCell>
            {details ? (
              <>
                <TableCell className="hidden text-right md:table-cell">
                  <SkeletonText className="w-20" />
                </TableCell>
                <TableCell className="hidden text-right lg:table-cell">
                  <SkeletonText className="w-32" />
                </TableCell>
              </>
            ) : null}
            <TableCell className="hidden text-right sm:table-cell">
              <SkeletonText className="w-20" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

type InvoiceShape = {
  customers?: boolean
  /** Whether each row also has a button that downloads it. */
  download?: boolean
}

/** Stands in for an `InvoiceTable`. */
export function InvoiceTableSkeleton({
  customers = false,
  download = false,
}: InvoiceShape) {
  return (
    <Table>
      <InvoiceColumns customers={customers} />
      <TableBody>
        {["w-28", "w-32", "w-24", "w-30"].map((width) => (
          <TableRow key={width}>
            <TableCell>
              <SkeletonText className="w-28" />
              {customers ? (
                <span className="block sm:hidden">
                  <SkeletonText className={width} />
                </span>
              ) : null}
              <span className="block sm:hidden">
                <SkeletonText className="w-20" />
              </span>
            </TableCell>
            {customers ? (
              <TableCell className="hidden sm:table-cell">
                <SkeletonText className={width} />
              </TableCell>
            ) : null}
            <TableCell className="hidden sm:table-cell">
              <SkeletonBadge />
            </TableCell>
            <TableCell className="hidden text-right sm:table-cell">
              <SkeletonText className="w-20" />
            </TableCell>
            <TableCell className="text-right">
              <SkeletonText className="w-14" />
              <span className="mt-space-xsmall block sm:hidden">
                <SkeletonBadge />
              </span>
            </TableCell>
            <TableCell className="text-right">
              <span className="inline-flex gap-space-xsmall align-middle">
                <SkeletonButton size="sm" className="w-12" />
                {download ? (
                  <SkeletonButton
                    size="sm"
                    className="w-7 pointer-coarse:w-10"
                  />
                ) : null}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** The same on its own, inside a page that's already there. */
export function InvoicesSkeleton(shape: InvoiceShape) {
  return (
    <SkeletonGroup label="Loading invoices…">
      <InvoiceTableSkeleton {...shape} />
    </SkeletonGroup>
  )
}

/** Stands in for the table of what the provider sent. */
export function EventTableSkeleton() {
  return (
    <Table>
      <EventColumns retries={false} />
      <TableBody>
        {["w-52", "w-40", "w-60", "w-48", "w-44"].map((width) => (
          <TableRow key={width}>
            <TableCell>
              <span className="text-xs/5">
                <SkeletonText className={width} />
              </span>
              <span className="block sm:hidden">
                <SkeletonText className="w-32" />
              </span>
            </TableCell>
            <TableCell>
              <SkeletonBadge />
            </TableCell>
            <TableCell className="hidden text-right sm:table-cell">
              <SkeletonText className="w-36" />
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  )
}

/** Stands in for a `PlanHeading`: the plan, and what it costs at the right. */
export function PlanHeadingSkeleton() {
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-space-large text-sm">
      <p className="flex items-center gap-space-small text-base">
        <SkeletonText className="w-20" />
        <Skeleton className="h-5 w-14 rounded-full" />
      </p>
      <div className="grid gap-space-xsmall text-right">
        <p className="text-base">
          <SkeletonText className="w-24" />
        </p>
        <p>
          <SkeletonText className="w-36" />
        </p>
      </div>
    </div>
  )
}
