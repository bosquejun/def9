import { useModule, usePermission } from "@def9/admin-kit"
import { Badge } from "@def9/ui/components/badge"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import {
  Table,
  TableBody,
  TableCaption,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { Search01Icon, WebhookIcon } from "@hugeicons/core-free-icons"
import { useMutation, useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Fragment } from "react"

import { contract, permissions } from "../contract.ts"
import { formatDateTime } from "./format.ts"
import { FailureRow, ShowMore, useProviderName } from "./parts.tsx"

/** How far the app got with an event. */
export const eventStatuses = [
  { value: "done", label: "Handled", tone: "success" },
  { value: "pending", label: "Waiting", tone: "default" },
  { value: "failed", label: "Failed", tone: "destructive" },
] as const
type Status = (typeof eventStatuses)[number]["value"]

/** What the provider sent, with a way to handle a failed one again. */
export function Events({ status }: { status: Status | undefined }) {
  const { q } = useModule(contract)
  const provider = useProviderName()
  const manage = usePermission(contract, permissions.customers.manage)
  const retry = useMutation(q.retryEvent.mutationOptions())
  const list = useSuspenseInfiniteQuery(
    q.listEvents.infiniteQueryOptions({ limit: 25, status })
  )
  const events = list.data.pages.flatMap((page) => page.data)
  const retries = manage && events.some(({ status }) => status === "failed")

  if (!events.length) {
    return (
      <EmptyState
        layout="stacked"
        icon={status ? Search01Icon : WebhookIcon}
        heading={<h3>{status ? "No event matches" : "No events yet"}</h3>}
      >
        {status
          ? "No event has this status."
          : `${provider} sends one each time a subscription, invoice or price changes.`}
      </EmptyState>
    )
  }
  return (
    <div className="grid gap-space-medium">
      <Table>
        <TableCaption className="sr-only">{provider}’s events</TableCaption>
        <EventColumns retries={retries} />
        <TableBody>
          {events.map((event) => {
            const failure =
              retry.variables?.id === event.id
                ? retry.error?.message
                : undefined
            return (
              <Fragment key={event.id}>
                <TableRow className={failure ? "border-b-0" : undefined}>
                  <TableCell className="whitespace-normal">
                    <EventName type={event.type} />
                    <span className="block text-muted-foreground tabular-nums sm:hidden">
                      {formatDateTime(event.createdAt)}
                    </span>
                    {event.problem ? (
                      <span className="block max-w-prose text-pretty text-muted-foreground">
                        {event.problem}
                      </span>
                    ) : null}
                    {event.source === "catch_up" ? (
                      <span className="block text-muted-foreground">
                        Never arrived. The hourly check found it.
                      </span>
                    ) : null}
                  </TableCell>
                  <TableCell>
                    <EventBadge status={event.status} />
                  </TableCell>
                  <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                    {formatDateTime(event.createdAt)}
                  </TableCell>
                  {retries ? (
                    <TableCell className="text-right">
                      {event.status === "failed" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={retry.isPending}
                          aria-label={`Try again: ${event.type}`}
                          onClick={() => retry.mutate({ id: event.id })}
                        >
                          {retry.isPending && retry.variables.id === event.id
                            ? "Trying…"
                            : "Try again"}
                        </Button>
                      ) : null}
                    </TableCell>
                  ) : null}
                </TableRow>
                <FailureRow message={failure} columns={4} />
              </Fragment>
            )
          })}
        </TableBody>
      </Table>
      <ShowMore list={list} />
    </div>
  )
}

/** The table's columns, which its skeleton shares. */
export function EventColumns({ retries }: { retries: boolean }) {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Event</TableHead>
        <TableHead>Status</TableHead>
        <TableHead className="hidden text-right sm:table-cell">
          Received
        </TableHead>
        {retries ? (
          <TableHead className="w-24">
            <span className="sr-only">Actions</span>
          </TableHead>
        ) : null}
      </TableRow>
    </TableHeader>
  )
}

/** An event's name, which breaks after a dot when it doesn't fit. */
function EventName({ type }: { type: string }) {
  return (
    <span className="font-mono text-xs/5 wrap-anywhere">
      {type.split(".").map((part, index) => (
        <Fragment key={index}>
          {index ? "." : null}
          {index ? <wbr /> : null}
          {part}
        </Fragment>
      ))}
    </span>
  )
}

function EventBadge({ status }: { status: Status }) {
  const known = eventStatuses.find(({ value }) => value === status)
  return <Badge variant={known?.tone}>{known?.label ?? status}</Badge>
}
