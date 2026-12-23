import { AdminPage, useModule, useModuleSearch } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { Input } from "@def9/ui/components/input"
import { Loader } from "@def9/ui/components/loader"
import { Search01Icon } from "@hugeicons/core-free-icons"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import { contract } from "../contract.ts"
import { CustomerTable } from "./customer-table.tsx"
import { ShowMore, StatusFilter } from "./parts.tsx"
import { subscriptionStatuses } from "./status.tsx"

type Status = (typeof subscriptionStatuses)[number]["value"]

/** Everyone who pays or tried to, with a way to find one of them. */
export default function Customers() {
  const [{ status, search }, change] = useModuleSearch<"status" | "search">()
  const chosen = subscriptionStatuses.find(({ value }) => value === status)
  return (
    <AdminPage
      title="Customers"
      description="Everyone who opened the payment page, the newest first."
    >
      <div className="flex flex-wrap items-center gap-space-small">
        <Search value={search} onSearch={(search) => void change({ search })} />
        <StatusFilter
          statuses={subscriptionStatuses}
          value={chosen?.value}
          onChange={(status) => void change({ status })}
        />
      </div>
      <Suspense fallback={<Loader label="Loading customers…" />}>
        <Results
          status={chosen?.value}
          search={search}
          onClear={() => void change({ status: undefined, search: undefined })}
        />
      </Suspense>
    </AdminPage>
  )
}

function Search({
  value = "",
  onSearch,
}: {
  value?: string
  onSearch: (search: string | undefined) => void
}) {
  const [text, setText] = useState(value)
  const [searched, setSearched] = useState(value)
  // The address changed, such as with the back button or "Show everyone".
  if (searched !== value) {
    setSearched(value)
    setText(value)
  }
  return (
    <form
      role="search"
      className="flex min-w-0 grow items-center gap-space-small sm:grow-0"
      onSubmit={(event) => {
        event.preventDefault()
        onSearch(text.trim() || undefined)
      }}
    >
      <Input
        type="search"
        aria-label="Whole email address or ID"
        placeholder="Whole email address or ID"
        autoComplete="off"
        maxLength={255}
        value={text}
        onChange={(event) => setText(event.target.value)}
        className="min-w-0 sm:w-72"
      />
      <Button type="submit" variant="outline">
        <Icon icon={Search01Icon} data-icon="inline-start" />
        Search
      </Button>
    </form>
  )
}

function Results({
  status,
  search,
  onClear,
}: {
  status: Status | undefined
  search: string | undefined
  onClear: () => void
}) {
  const { q } = useModule(contract)
  const list = useSuspenseInfiniteQuery(
    q.listCustomers.infiniteQueryOptions({ limit: 25, status, search })
  )
  const customers = list.data.pages.flatMap((page) => page.data)

  if (customers.length) {
    return (
      <div className="grid gap-space-medium">
        <CustomerTable caption="Customers" customers={customers} details />
        <ShowMore list={list} />
      </div>
    )
  }
  if (!status && !search) {
    return (
      <EmptyState>
        Nobody has subscribed yet. Someone shows here once they open the payment
        page.
      </EmptyState>
    )
  }
  return (
    <div className="grid justify-items-start gap-space-medium">
      <p className="max-w-prose text-sm text-pretty text-muted-foreground">
        {search
          ? "No customer matches. Search for a whole email address, or for an ID from here or from Stripe."
          : "No customer has this status."}
      </p>
      <Button variant="outline" onClick={onClear}>
        Show everyone
      </Button>
    </div>
  )
}
