import { AdminPage, ModuleLink, useModule } from "@def9/admin-kit"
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
import { SkeletonGroup, SkeletonText } from "@def9/ui/components/skeleton"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { formatCount, formatDate } from "./format.ts"

export default function FeedbackList() {
  return (
    <AdminPage title="Feedback" description="Most votes first.">
      <Suspense fallback={<RequestsSkeleton />}>
        <Requests />
      </Suspense>
    </AdminPage>
  )
}

function Columns() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Title</TableHead>
        <TableHead className="w-24 text-right">Votes</TableHead>
        <TableHead className="hidden w-36 text-right sm:table-cell">
          Added
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function RequestsSkeleton() {
  return (
    <SkeletonGroup label="Loading feedback…">
      <Table>
        <Columns />
        <TableBody>
          {["w-56", "w-72", "w-48", "w-64", "w-40", "w-80"].map((width) => (
            <TableRow key={width}>
              <TableCell>
                <SkeletonText className={width} />
              </TableCell>
              <TableCell className="text-right">
                <SkeletonText className="w-8" />
              </TableCell>
              <TableCell className="hidden text-right sm:table-cell">
                <SkeletonText className="w-20" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SkeletonGroup>
  )
}

function Requests() {
  const { q } = useModule(contract)
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useSuspenseInfiniteQuery(
      q.listTopFeedbacks.infiniteQueryOptions({ limit: 20 })
    )
  const items = data.pages.flatMap((page) => page.data)

  return (
    <>
      {items.length ? (
        <Table>
          <Columns />
          <TableBody>
            {items.map(({ id, title, votes, createdAt }) => (
              <TableRow key={id}>
                <TableCell className="wrap-anywhere whitespace-normal">
                  <ModuleLink
                    to="/$id"
                    params={{ id }}
                    className="font-medium underline-offset-4 hover:underline"
                  >
                    {title}
                  </ModuleLink>
                </TableCell>
                <TableCell className="text-right tabular-nums">
                  {formatCount(votes)}
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {formatDate(createdAt)}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          layout="page"
          icon={Message01Icon}
          heading={<h2>No feedback yet</h2>}
        >
          New requests show here as people send them.
        </EmptyState>
      )}
      {error ? (
        <p role="alert" className="text-sm text-error">
          {error.message}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </>
  )
}
