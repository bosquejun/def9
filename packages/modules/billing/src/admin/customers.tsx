import { AdminPage, useModule, useModuleSearch } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Input } from "@def9/ui/components/input"
import { SkeletonGroup } from "@def9/ui/components/skeleton"
import { cn } from "@def9/ui/lib/utils"
import { Search01Icon, UserMultiple02Icon } from "@hugeicons/core-free-icons"
import { useSuspenseInfiniteQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import { contract } from "../contract.ts"
import { otherPrice } from "./attention.ts"
import { CustomerTable } from "./customer-table.tsx"
import {
  hiddenWhenEmpty,
  NoMatches,
  NothingYet,
  OperatorTestMode,
  ShowMore,
  StatusFilter,
  useProviderName,
} from "./parts.tsx"
import { CustomerTableSkeleton } from "./skeletons.tsx"
import { subscriptionStatuses } from "./status.tsx"

/** The provider's states, and the one that only this app's config knows. */
const states = [
  ...subscriptionStatuses,
  { value: otherPrice, label: "Other price" } as const,
]
type State = (typeof states)[number]["value"]

/** Everyone who pays or tried to, with a way to find one of them. */
export default function Customers() {
  const [{ status, search }, change] = useModuleSearch<"status" | "search">()
  const chosen = states.find(({ value }) => value === status)
  return (
    <AdminPage
      title="Customers"
      description="Everyone who opened the payment page, the newest first."
      actions={<OperatorTestMode />}
    >
      <div
        className={cn(
          "flex flex-wrap items-center gap-space-small",
          !chosen && !search && hiddenWhenEmpty
        )}
      >
        <Search value={search} onSearch={(search) => void change({ search })} />
        <StatusFilter
          statuses={states}
          value={chosen?.value}
          onChange={(status) => void change({ status })}
        />
      </div>
      <Suspense
        fallback={
          <SkeletonGroup label="Loading customers…">
            <CustomerTableSkeleton details />
          </SkeletonGroup>
        }
      >
        <Results
          state={chosen?.value}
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
  state,
  search,
  onClear,
}: {
  state: State | undefined
  search: string | undefined
  onClear: () => void
}) {
  const { q } = useModule(contract)
  const provider = useProviderName()
  const list = useSuspenseInfiniteQuery(
    q.listCustomers.infiniteQueryOptions({
      limit: 25,
      search,
      ...(state === otherPrice ? { unknownPrice: true } : { status: state }),
    })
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
  if (!state && !search) {
    return (
      <NothingYet icon={UserMultiple02Icon} heading="No customers yet">
        Someone shows here once they open the payment page.
      </NothingYet>
    )
  }
  return (
    <NoMatches
      heading="No customer matches"
      reset="Show everyone"
      onReset={onClear}
    >
      {search
        ? `Search for a whole email address, or for an ID from here or from ${provider}.`
        : state === otherPrice
          ? "Every subscription has a price from your config."
          : "No customer has this status."}
    </NoMatches>
  )
}
