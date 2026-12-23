import { ModuleLink, useModule } from "@def9/admin-kit"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Message01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { formatCount } from "./format.ts"

/** The most wanted feedback, on the admin's first page. */
export function TopFeedback() {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(
    q.listTopFeedbacks.queryOptions({ limit: 5 })
  )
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
      {data.data.length ? (
        <ul className="divide-y border-y">
          {data.data.map(({ id, title, votes }) => (
            <li
              key={id}
              className="flex items-baseline gap-space-medium py-space-small text-[0.8125rem]"
            >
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
      ) : (
        <EmptyState
          layout="stacked"
          icon={Message01Icon}
          heading={<h3>No feedback yet</h3>}
        >
          The most wanted requests show here.
        </EmptyState>
      )}
    </div>
  )
}
