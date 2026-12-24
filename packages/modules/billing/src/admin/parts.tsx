import { ModuleLink, useModule } from "@def9/admin-kit"
import { Badge } from "@def9/ui/components/badge"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon, type IconData } from "@def9/ui/components/icon"
import { TableCell, TableRow } from "@def9/ui/components/table"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { cn } from "@def9/ui/lib/utils"
import {
  Copy01Icon,
  Search01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Fragment, useId, useState, type ReactNode } from "react"

import { contract } from "../contract.ts"

/** A link that stands on its own, such as at the end of a row. */
export const linkStyle =
  "text-blueprint-hover underline-offset-4 hover:underline"

/** Says that no real money moves, wherever amounts show. */
export function TestMode({ on }: { on: boolean }) {
  return on ? <Badge variant="warning">Test mode</Badge> : null
}

/** Whether people can pay. It only changes when the app restarts. */
function useModeQuery() {
  const { q } = useModule(contract)
  return { ...q.getMode.queryOptions({}), staleTime: Infinity }
}

/** Who takes the payments, by the name to show an operator. */
export const useProviderName = () =>
  useSuspenseQuery(useModeQuery()).data.provider.name

/** The test mode badge, for an operator's page whose own data doesn't say it. */
export function OperatorTestMode() {
  const { data } = useQuery(useModeQuery())
  return <TestMode on={data?.testMode ?? false} />
}

/**
 * What an empty list says. Before there's a key nothing can come, so
 * it says that instead, and where to change it.
 */
export function NothingYet({
  icon,
  heading,
  children,
}: {
  icon: IconData
  heading: string
  children: ReactNode
}) {
  const { data } = useSuspenseQuery(useModeQuery())
  if (data.canPay) {
    return (
      <EmptyState layout="page" icon={icon} heading={<h2>{heading}</h2>}>
        {children}
      </EmptyState>
    )
  }
  return (
    <EmptyState
      layout="page"
      icon={icon}
      heading={<h2>{heading}</h2>}
      actions={
        <ModuleLink to="/connection" className={buttonVariants({ size: "lg" })}>
          Connect {data.provider.name}
        </ModuleLink>
      }
    >
      Nobody can pay yet, because the app isn’t connected to{" "}
      {data.provider.name}.
    </EmptyState>
  )
}

/** What a list says when its search or filter leaves nothing. */
export function NoMatches({
  heading,
  children,
  reset,
  onReset,
}: {
  heading: string
  children: ReactNode
  /** What the button that clears the filter says. */
  reset: string
  onReset: () => void
}) {
  return (
    <EmptyState
      layout="page"
      icon={Search01Icon}
      heading={<h2>{heading}</h2>}
      actions={
        <Button variant="outline" size="lg" onClick={onReset}>
          {reset}
        </Button>
      }
    >
      {children}
    </EmptyState>
  )
}

/** Hides a list's search and filter while there's nothing to narrow. */
export const hiddenWhenEmpty =
  "has-[~[data-slot=empty-state][data-layout=page]]:hidden"

/** What went wrong with a table row's action, as a row of its own under it. */
export function FailureRow({
  message,
  columns,
}: {
  message: string | undefined
  columns: number
}) {
  if (!message) return null
  return (
    <TableRow className="hover:bg-transparent">
      <TableCell colSpan={columns} className="pt-0 whitespace-normal">
        <Failure message={message} />
      </TableCell>
    </TableRow>
  )
}

/** What went wrong with an action, next to its button. */
export function Failure({
  message,
  className,
}: {
  message: string | undefined
  className?: string
}) {
  return (
    <p
      role="alert"
      className={cn("text-sm text-pretty text-error empty:hidden", className)}
    >
      {message}
    </p>
  )
}

/** The same inside an alert, in line with the alert's text. */
export function AlertFailure({ message }: { message: string | undefined }) {
  return (
    <Failure message={message} className="group-has-[>svg]/alert:col-start-2" />
  )
}

/**
 * A titled part of a page with a rule above it. On a wide page the title sits
 * at the left and the content beside it.
 */
export function Section({
  title,
  description,
  children,
}: {
  title: ReactNode
  description?: ReactNode
  children: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="grid gap-space-medium border-t pt-space-xlarge @3xl/main:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @3xl/main:gap-space-xxlarge"
    >
      <div className="grid content-start gap-space-xsmall">
        <h2 id={id} className="text-sm font-semibold">
          {title}
        </h2>
        {description ? (
          <p className="text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <div className="grid min-w-0 content-start justify-items-start gap-space-small">
        {children}
      </div>
    </section>
  )
}

/** A record's facts, for the column at the right of its page. */
export function Facts({
  title,
  facts,
  code = false,
}: {
  title: string
  facts: readonly { label: string; value: ReactNode }[]
  /** Whether the labels are names from the code. */
  code?: boolean
}) {
  const id = useId()
  return (
    <section aria-labelledby={id} className="grid gap-space-medium">
      <h2 id={id} className="text-sm font-semibold">
        {title}
      </h2>
      <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-space-xlarge gap-y-space-medium text-[0.8125rem]">
        {facts.map(({ label, value }) => (
          <Fragment key={label}>
            <dt
              className={cn(
                "text-muted-foreground",
                code && "font-mono text-xs/5"
              )}
            >
              {label}
            </dt>
            <dd className="text-right wrap-anywhere tabular-nums">{value}</dd>
          </Fragment>
        ))}
      </dl>
    </section>
  )
}

type Pages = {
  hasNextPage: boolean
  isFetchingNextPage: boolean
  fetchNextPage: () => Promise<unknown>
  error: Error | null
}

/** The rest of a list, when there is more. */
export function ShowMore({ list }: { list: Pages }) {
  return (
    <>
      <Failure message={list.error?.message} />
      {list.hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={list.isFetchingNextPage}
          onClick={() => void list.fetchNextPage()}
        >
          {list.isFetchingNextPage ? "Loading…" : "Show more"}
        </Button>
      ) : null}
    </>
  )
}

const any = "any"

/** Narrows a list to one status, or shows every one. */
export function StatusFilter<Status extends string>({
  statuses,
  value,
  onChange,
}: {
  statuses: readonly { value: Status; label: string }[]
  value: Status | undefined
  onChange: (status: Status | undefined) => void
}) {
  const items = [{ value: any, label: "Any status" }, ...statuses]
  return (
    <Select
      items={items}
      value={value ?? any}
      onValueChange={(next) =>
        onChange(statuses.find(({ value }) => value === next)?.value)
      }
    >
      <SelectTrigger aria-label="Status" className="w-40">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}

/** Something to paste elsewhere, with a button that copies it. */
export function Copyable({ text, label }: { text: string; label: string }) {
  const [copied, setCopied] = useState(false)
  return (
    <div className="flex max-w-full items-start gap-space-small">
      <code className="min-w-0 rounded-sm bg-muted px-space-small py-space-xsmall font-mono text-xs/5 break-all text-foreground select-all">
        {text}
      </code>
      {/* Browsers leave the clipboard out of pages without HTTPS. */}
      {"clipboard" in navigator ? (
        <Button
          variant="outline"
          size="sm"
          aria-label={copied ? "Copied" : `Copy ${label}`}
          onClick={() =>
            void navigator.clipboard.writeText(text).then(() => setCopied(true))
          }
        >
          <Icon
            icon={copied ? Tick02Icon : Copy01Icon}
            data-icon="inline-start"
          />
          {copied ? "Copied" : "Copy"}
        </Button>
      ) : null}
    </div>
  )
}
