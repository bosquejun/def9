import { AdminPage, useModule, useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { Building06Icon } from "@hugeicons/core-free-icons"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { formatDate } from "./format.ts"

/** Every organization in the app, for staff, each with a way into it. */
export default function AllOrganizations() {
  const { q } = useModule(contract)
  const { open, id: openId } = useTenant()
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(
      q.browseOrganizations.infiniteQueryOptions({ limit: 25 })
    )
  const organizations = data.pages.flatMap((page) => page.data)

  return (
    <AdminPage
      title="All organizations"
      description="Open one to support its members. You act there with your own roles, and appear in none of its lists."
    >
      {organizations.length ? (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Name</TableHead>
              <TableHead className="hidden w-40 sm:table-cell">
                Created
              </TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {organizations.map((organization) => {
              const isOpen =
                organization.slug === openId || organization.id === openId
              return (
                <TableRow key={organization.id}>
                  <TableCell className="font-medium">
                    {organization.name}
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                    {formatDate(organization.createdAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={isOpen}
                      aria-label={
                        isOpen
                          ? `Open now: ${organization.name}`
                          : `Open ${organization.name}`
                      }
                      onClick={() => open(organization.slug)}
                    >
                      {isOpen ? "Open now" : "Open"}
                    </Button>
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          layout="page"
          icon={Building06Icon}
          heading={<h2>No organizations yet</h2>}
        >
          Each one shows here once someone creates it.
        </EmptyState>
      )}
      {hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Show more"}
        </Button>
      ) : null}
    </AdminPage>
  )
}
