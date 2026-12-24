import { AdminPage, useModule, useModuleSearch } from "@def9/admin-kit"
import { Loader } from "@def9/ui/components/loader"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { Connection } from "./connection.tsx"
import { Events, eventStatuses } from "./events.tsx"
import { StatusFilter, TestMode } from "./parts.tsx"

/** Whether the app and the provider can hear each other, and what it sent. */
export default function ConnectionPage() {
  const { q } = useModule(contract)
  const { data: setup } = useSuspenseQuery(q.getSetup.queryOptions({}))
  const [{ status }, change] = useModuleSearch<"status">()
  const provider = setup.provider.name
  const chosen = eventStatuses.find(({ value }) => value === status)

  return (
    <AdminPage
      title={provider}
      description={`${provider} takes the payments and keeps the prices. Its keys are environment variables, so they never show here.`}
      actions={<TestMode on={setup.testMode} />}
    >
      <Connection setup={setup} />
      <section aria-labelledby="events" className="grid gap-space-medium">
        <div className="flex flex-wrap items-end justify-between gap-space-medium">
          <div className="grid gap-space-xsmall">
            <h2 id="events" className="text-sm font-semibold">
              Events
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">
              What {provider} said in the last 30 days, the newest first.
            </p>
          </div>
          <StatusFilter
            statuses={eventStatuses}
            value={chosen?.value}
            onChange={(status) => void change({ status })}
          />
        </div>
        <Suspense fallback={<Loader label="Loading events…" />}>
          <Events status={chosen?.value} />
        </Suspense>
      </section>
    </AdminPage>
  )
}
