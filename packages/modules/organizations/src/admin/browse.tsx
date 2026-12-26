import { AdminPage, ModuleLink, useModule, useTenant } from "@def9/admin-kit"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { Add01Icon, Building06Icon } from "@hugeicons/core-free-icons"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { ExistingDataNotice } from "./existing-data.tsx"
import { formatDate } from "./format.ts"
import { useRules } from "./rules.ts"

/** Every organization in the app, for staff, each with a way into it. */
export default function AllOrganizations() {
  const rules = useRules()
  return (
    <AdminPage
      title="All organizations"
      description="Open one to support its members. You act there with your own roles, and appear in none of its lists."
      actions={
        rules?.canCreate ? (
          <ModuleLink to="/new" className={buttonVariants()}>
            <Icon icon={Add01Icon} data-icon="inline-start" />
            New organization
          </ModuleLink>
        ) : null
      }
    >
      <Suspense fallback={<OrganizationsSkeleton />}>
        <ExistingDataNotice />
        <Organizations />
      </Suspense>
    </AdminPage>
  )
}

function Columns() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Name</TableHead>
        <TableHead className="hidden w-40 sm:table-cell">Created</TableHead>
        <TableHead className="w-28">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function OrganizationsSkeleton() {
  return (
    <SkeletonGroup label="Loading organizations…">
      <Table>
        <Columns />
        <TableBody>
          {["w-32", "w-44", "w-28", "w-40", "w-36"].map((width) => (
            <TableRow key={width}>
              <TableCell>
                <span className="grid">
                  <span>
                    <SkeletonText className={width} />
                  </span>
                  <span>
                    <SkeletonText className="w-24" />
                  </span>
                </span>
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <SkeletonText className="w-20" />
              </TableCell>
              <TableCell className="text-right">
                <SkeletonButton size="sm" className="w-12" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SkeletonGroup>
  )
}

function Organizations() {
  const { q } = useModule(contract)
  const { open, id: openId } = useTenant()
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage } =
    useSuspenseInfiniteQuery(
      q.browseOrganizations.infiniteQueryOptions({ limit: 25 })
    )
  const organizations = data.pages.flatMap((page) => page.data)

  return (
    <>
      {organizations.length ? (
        <Table>
          <Columns />
          <TableBody>
            {organizations.map((organization) => {
              const isOpen =
                organization.slug === openId || organization.id === openId
              return (
                <TableRow key={organization.id}>
                  <TableCell>
                    <span className="grid min-w-0">
                      <span className="truncate font-medium">
                        {organization.name}
                      </span>
                      <span className="truncate text-muted-foreground">
                        {organization.slug}
                      </span>
                    </span>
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
    </>
  )
}
