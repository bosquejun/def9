import {
  AdminPage,
  AdminPageSkeleton,
  useModule,
  useModuleSearch,
} from "@def9/admin-kit"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { StepGuide } from "@def9/ui/components/step-guide"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"

import { contract } from "../contract.ts"
import { Connection } from "./connection.tsx"
import { Events, eventStatuses } from "./events.tsx"
import { StatusFilter, TestMode } from "./parts.tsx"
import { EventTableSkeleton } from "./skeletons.tsx"

/** Whether the app and the provider can hear each other, and what it sent. */
export default function ConnectionPage() {
  return (
    <Suspense fallback={<ProviderSkeleton />}>
      <Provider />
    </Suspense>
  )
}

const description = (provider: ReactNode) => (
  <>
    {provider} takes the payments and keeps the prices. Its keys are environment
    variables, so they never show here.
  </>
)

/** Leaves room for the provider's name, which comes with the data. */
function ProviderSkeleton() {
  const name = <SkeletonText className="w-10" />
  return (
    <AdminPageSkeleton
      description={description(name)}
      label="Loading the connection…"
    >
      <section className="grid gap-space-medium">
        <div className="flex items-baseline justify-between gap-space-medium">
          <h2 className="text-sm font-semibold">Connection</h2>
          <p className="text-xs">
            <SkeletonText />
          </p>
        </div>
        <StepGuide
          label="Connection"
          steps={["Secret key", "Prices", "Events", "App address"].map(
            (title) => ({
              value: title,
              title,
              status: <SkeletonText className="w-10" />,
              content: (
                <p>
                  <SkeletonText className="w-56 sm:w-96" />
                </p>
              ),
            })
          )}
        />
      </section>
      <EventsSection
        provider={name}
        filter={<SkeletonButton className="w-40" />}
      >
        <EventTableSkeleton />
      </EventsSection>
    </AdminPageSkeleton>
  )
}

function EventsSection({
  provider,
  filter,
  children,
}: {
  provider: ReactNode
  filter: ReactNode
  children: ReactNode
}) {
  return (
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
        {filter}
      </div>
      {children}
    </section>
  )
}

function Provider() {
  const { q } = useModule(contract)
  const { data: setup } = useSuspenseQuery(q.getSetup.queryOptions({}))
  const [{ status }, change] = useModuleSearch<"status">()
  const provider = setup.provider.name
  const chosen = eventStatuses.find(({ value }) => value === status)

  return (
    <AdminPage
      title={provider}
      description={description(provider)}
      actions={<TestMode on={setup.testMode} />}
    >
      <Connection setup={setup} />
      <EventsSection
        provider={provider}
        filter={
          <StatusFilter
            statuses={eventStatuses}
            value={chosen?.value}
            onChange={(status) => void change({ status })}
          />
        }
      >
        <Suspense
          fallback={
            <SkeletonGroup label="Loading events…">
              <EventTableSkeleton />
            </SkeletonGroup>
          }
        >
          <Events status={chosen?.value} />
        </Suspense>
      </EventsSection>
    </AdminPage>
  )
}
