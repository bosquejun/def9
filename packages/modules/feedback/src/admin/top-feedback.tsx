import { ModuleLink, useModule } from "@def9/admin-kit"
import { EmptyState } from "@def9/ui/components/empty-state"
import { SkeletonGroup, SkeletonText } from "@def9/ui/components/skeleton"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { formatCount } from "./format.ts"

/** The most wanted feedback, on the admin's first page. */
export function TopFeedback() {
  return (
    <div className="grid gap-space-medium">
      <div className="flex items-baseline justify-between gap-space-medium">
        <h2 className="text-base font-semibold">Top feedback</h2>
        <ModuleLink
          to="/"
          className="text-[0.8125rem] text-blueprint-hover underline-offset-4 hover:underline"
        >
          See all
        </ModuleLink>
      </div>
      <Suspense fallback={<RequestsSkeleton />}>
        <Requests />
      </Suspense>
    </div>
  )
}

const row =
  "flex items-baseline gap-space-medium py-space-small text-[0.8125rem]"

function RequestsSkeleton() {
  return (
    <SkeletonGroup label="Loading the top feedback…">
      <ul className="divide-y border-y">
        {["w-56", "w-40", "w-64", "w-48", "w-52"].map((width) => (
          <li key={width} className={row}>
            <span className="min-w-0 flex-1">
              <SkeletonText className={width} />
            </span>
            <span>
              <SkeletonText className="w-12" />
            </span>
          </li>
        ))}
      </ul>
    </SkeletonGroup>
  )
}

function Requests() {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(
    q.listTopFeedbacks.queryOptions({ limit: 5 })
  )
  if (!data.data.length) {
    return (
      <EmptyState
        layout="stacked"
        icon={Message01Icon}
        heading={<h3>No feedback yet</h3>}
      >
        The most wanted requests show here.
      </EmptyState>
    )
  }
  return (
    <ul className="divide-y border-y">
      {data.data.map(({ id, title, votes }) => (
        <li key={id} className={row}>
          <ModuleLink
            to="/$id"
            params={{ id }}
            className="min-w-0 flex-1 truncate underline-offset-4 hover:underline"
          >
            {title}
          </ModuleLink>
          <span className="shrink-0 text-muted-foreground tabular-nums">
            {formatCount(votes)} {votes === 1 ? "vote" : "votes"}
          </span>
        </li>
      ))}
    </ul>
  )
}
