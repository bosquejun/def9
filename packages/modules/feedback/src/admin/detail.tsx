import {
  AdminPage,
  AdminPageSkeleton,
  PageTabs,
  useModule,
  useModuleParams,
} from "@def9/admin-kit"
import { SkeletonText } from "@def9/ui/components/skeleton"
import { ChartIncreaseIcon, CodeIcon } from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"

import { contract } from "../contract.ts"
import { formatCount, formatDate, formatDateTime } from "./format.ts"
import { Ranking, RankingSkeleton, useRanking } from "./ranking.tsx"

const back = { to: "/", label: "Feedback" }

const tabs = {
  ranking: { value: "ranking", label: "Ranking", icon: ChartIncreaseIcon },
  json: { value: "json", label: "JSON", icon: CodeIcon },
}

export default function FeedbackDetail() {
  return (
    <Suspense fallback={<RequestSkeleton />}>
      <Request />
    </Suspense>
  )
}

function RequestSkeleton() {
  return (
    <AdminPageSkeleton
      back={back}
      label="Loading the request…"
      description={<SkeletonText className="w-32" />}
      aside={
        <Details
          votes={<SkeletonText className="w-8" />}
          rank={<SkeletonText className="w-16" />}
          added={<SkeletonText className="w-36" />}
          updated={<SkeletonText className="w-36" />}
          id={<SkeletonText className="w-44" />}
        />
      }
    >
      <PageTabs
        label="Feedback request"
        tabs={Object.values(tabs).map((tab) => ({
          ...tab,
          content: <RankingSkeleton />,
        }))}
      />
    </AdminPageSkeleton>
  )
}

function Details(facts: {
  votes: ReactNode
  rank: ReactNode
  added: ReactNode
  updated: ReactNode
  id: ReactNode
}) {
  return (
    <section
      aria-labelledby="feedback-details"
      className="grid gap-space-medium"
    >
      <h2 id="feedback-details" className="text-sm font-semibold">
        Details
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-space-xlarge gap-y-space-medium text-[0.8125rem]">
        <dt className="text-muted-foreground">Votes</dt>
        <dd className="tabular-nums">{facts.votes}</dd>
        <dt className="text-muted-foreground">Rank</dt>
        <dd className="tabular-nums">{facts.rank}</dd>
        <dt className="text-muted-foreground">Added</dt>
        <dd>{facts.added}</dd>
        <dt className="text-muted-foreground">Updated</dt>
        <dd>{facts.updated}</dd>
        <dt className="text-muted-foreground">ID</dt>
        <dd className="font-mono text-xs/5 wrap-anywhere">{facts.id}</dd>
      </dl>
    </section>
  )
}

function Request() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(q.getFeedback.queryOptions({ id }))
  const ranking = useRanking(id)

  return (
    <AdminPage
      back={back}
      title={data.title}
      description={`Added ${formatDate(data.createdAt)}`}
      aside={
        <Details
          votes={formatCount(data.votes)}
          rank={ranking.summary}
          added={formatDateTime(data.createdAt)}
          updated={formatDateTime(data.updatedAt)}
          id={data.id}
        />
      }
    >
      <PageTabs
        label="Feedback request"
        tabs={[
          {
            ...tabs.ranking,
            content: <Ranking ranking={ranking} />,
          },
          {
            ...tabs.json,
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
