import {
  AdminPage,
  PageTabs,
  useModule,
  useModuleParams,
} from "@def9/admin-kit"
import { ChartIncreaseIcon, CodeIcon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { formatCount, formatDate, formatDateTime } from "./format.ts"
import { Ranking, useRanking } from "./ranking.tsx"

export default function FeedbackDetail() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(q.getFeedback.queryOptions({ id }))
  const ranking = useRanking(id)

  return (
    <AdminPage
      back={{ to: "/", label: "Feedback" }}
      title={data.title}
      description={`Added ${formatDate(data.createdAt)}`}
      aside={
        <section
          aria-labelledby="feedback-details"
          className="grid gap-space-medium"
        >
          <h2 id="feedback-details" className="text-sm font-semibold">
            Details
          </h2>
          <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-space-xlarge gap-y-space-medium text-[0.8125rem]">
            <dt className="text-muted-foreground">Votes</dt>
            <dd className="tabular-nums">{formatCount(data.votes)}</dd>
            <dt className="text-muted-foreground">Rank</dt>
            <dd className="tabular-nums">{ranking.summary}</dd>
            <dt className="text-muted-foreground">Added</dt>
            <dd>{formatDateTime(data.createdAt)}</dd>
            <dt className="text-muted-foreground">Updated</dt>
            <dd>{formatDateTime(data.updatedAt)}</dd>
            <dt className="text-muted-foreground">ID</dt>
            <dd className="font-mono text-xs/5 wrap-anywhere">{data.id}</dd>
          </dl>
        </section>
      }
    >
      <PageTabs
        label="Feedback request"
        tabs={[
          {
            value: "ranking",
            label: "Ranking",
            icon: ChartIncreaseIcon,
            content: <Ranking ranking={ranking} />,
          },
          {
            value: "json",
            label: "JSON",
            icon: CodeIcon,
            content: (
              <div className="grid gap-space-small">
                <p className="text-muted-foreground">
                  The record as the API returns it.
                </p>
                <pre className="overflow-x-auto rounded-md border bg-muted/40 p-space-medium font-mono text-xs/5">
                  {JSON.stringify(data, null, 2)}
                </pre>
              </div>
            ),
          },
        ]}
      />
    </AdminPage>
  )
}
