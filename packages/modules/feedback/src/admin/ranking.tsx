import { ModuleLink, useModule } from "@def9/admin-kit"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { SkeletonText } from "@def9/ui/components/skeleton"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { formatCount } from "./format.ts"

/** The most requests one list call returns, so the most ranked here. */
const ranked = 100
/** How many requests to show on each side of this one. */
const around = 2

export type FeedbackRanking = ReturnType<typeof useRanking>

/** Where a request stands among the most voted ones, and its neighbors. */
export function useRanking(id: string) {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(
    q.listTopFeedbacks.queryOptions({ limit: ranked })
  )
  const items = data.data
  const index = items.findIndex((item) => item.id === id)
  // With more pages, the total is unknown, so the rank is within the top 100.
  const of = data.meta.pagination.nextCursor
    ? `the top ${formatCount(ranked)}`
    : formatCount(items.length)
  const summary =
    index < 0
      ? `Below the top ${formatCount(ranked)}`
      : `${formatCount(index + 1)} of ${of}`
  const nearby =
    index < 0
      ? []
      : items
          .slice(Math.max(0, index - around), index + around + 1)
          .map((item) => ({
            ...item,
            rank: items.indexOf(item) + 1,
            current: item.id === id,
          }))
  return { summary, nearby, ranked: index >= 0 }
}

function Columns() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className="w-16 text-right">Rank</TableHead>
        <TableHead>Title</TableHead>
        <TableHead className="w-24 text-right">Votes</TableHead>
      </TableRow>
    </TableHeader>
  )
}

/** The ranking with its request in the middle of the ones around it. */
export function RankingSkeleton() {
  return (
    <div className="grid gap-space-small">
      <p>
        <SkeletonText className="w-72" />
      </p>
      <Table>
        <Columns />
        <TableBody>
          {["w-56", "w-40", "w-64", "w-48", "w-52"].map((width) => (
            <TableRow key={width}>
              <TableCell className="text-right">
                <SkeletonText className="w-4" />
              </TableCell>
              <TableCell>
                <SkeletonText className={width} />
              </TableCell>
              <TableCell className="text-right">
                <SkeletonText className="w-8" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}

export function Ranking({ ranking }: { ranking: FeedbackRanking }) {
  if (!ranking.ranked) {
    return (
      <p className="text-muted-foreground">
        {ranking.summary} by votes. Requests rank once they gather more votes
        than the {formatCount(ranked)}th.
      </p>
    )
  }
  return (
    <div className="grid gap-space-small">
      <p className="text-muted-foreground">
        {ranking.summary} by votes, with the requests around it.
      </p>
      <Table>
        <Columns />
        <TableBody>
          {ranking.nearby.map(({ id, title, votes, rank, current }) => (
            <TableRow
              key={id}
              aria-current={current ? "page" : undefined}
              className={
                current
                  ? "bg-blueprint-muted/40 hover:bg-blueprint-muted/40"
                  : undefined
              }
            >
              <TableCell className="text-right text-muted-foreground tabular-nums">
                {formatCount(rank)}
              </TableCell>
              <TableCell className="wrap-anywhere whitespace-normal">
                {current ? (
                  <span className="font-medium">{title}</span>
                ) : (
                  <ModuleLink
                    to="/$id"
                    params={{ id }}
                    className="underline-offset-4 hover:underline"
                  >
                    {title}
                  </ModuleLink>
                )}
              </TableCell>
              <TableCell className="text-right tabular-nums">
                {formatCount(votes)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  )
}
