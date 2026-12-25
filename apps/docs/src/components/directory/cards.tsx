"use client"

import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Search01Icon } from "@hugeicons/core-free-icons"
import Link from "fumadocs-core/link"
import { useSearchParams } from "next/navigation"
import {
  Suspense,
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useRef,
  useState,
  type ReactNode,
} from "react"
import { flushSync } from "react-dom"

import {
  filtersIn,
  matches,
  noFilters,
  queryOf,
  type CardFacts,
} from "@/lib/directory-filters"

import { DirectoryFilters } from "./filters.tsx"

/** Calls back when a link or the Back button changes the address. */
function FollowAddress({ onChange }: { onChange: () => void }) {
  const params = useSearchParams()
  const follow = useEffectEvent(onChange)
  // Before the browser paints, so Back doesn't show the whole list first.
  useLayoutEffect(() => follow(), [params])
  return null
}

/**
 * The filters, which the page's address has too. So people can share a filtered
 * list, and Back from a module's page returns to it.
 */
function useFilters(cards: readonly CardFacts[]) {
  const [filters, setFilters] = useState(noFilters)
  /** The card that a link led to while the filters left it out. */
  const [target, setTarget] = useState<{ id: string }>()
  /** The address's query, as it was last read or written here. */
  const query = useRef("")

  useEffect(() => {
    if (target) document.getElementById(target.id)?.scrollIntoView()
  }, [target])

  return {
    filters,
    setFilters,
    save(next = filters) {
      if (queryOf(next) === query.current) return
      query.current = queryOf(next)
      const { pathname } = window.location
      window.history.replaceState(null, "", pathname + query.current)
    },
    read() {
      const { search, hash } = window.location
      if (search === query.current) return
      query.current = search
      setFilters(filtersIn(search, cards))
      setTarget({ id: hash.slice(1) })
    },
  }
}

/**
 * The cards, three in a row where they fit, under a search and filters. The
 * page is built with every card on it, for search engines and for people
 * without JavaScript.
 */
export function DirectoryCards({
  cards,
  place,
}: {
  cards: (CardFacts & { card: ReactNode })[]
  /** What comes after the last card, while none is left out. */
  place: ReactNode
}) {
  const { filters, setFilters, save, read } = useFilters(cards)
  const list = useRef<HTMLUListElement>(null)
  const filtered = queryOf(filters) !== ""
  const left = cards.filter((card) => matches(card, filters))

  function change(next: typeof filters) {
    setFilters(next)
    save(next)
  }

  function clear() {
    // The button goes away, so the keyboard continues from the list.
    flushSync(() => change(noFilters))
    list.current?.focus({ preventScroll: true })
  }

  return (
    <div className="@container grid gap-space-large">
      <Suspense>
        <FollowAddress onChange={read} />
      </Suspense>
      <DirectoryFilters
        filters={filters}
        categories={[...new Set(cards.map(({ category }) => category))].sort()}
        status={filtered ? `Showing ${left.length} of ${cards.length}` : ""}
        onType={(search) => setFilters({ ...filters, search })}
        onChange={(next) => change({ ...filters, ...next })}
        onLeave={() => save()}
      />
      {left.length ? (
        <ul
          ref={list}
          tabIndex={-1}
          className="grid gap-space-medium outline-none @xl:grid-cols-2 @4xl:grid-cols-3"
        >
          {left.map(({ card }) => card)}
          {filtered ? null : place}
        </ul>
      ) : (
        <EmptyState
          layout="stacked"
          // The page has a grid behind it already.
          className="before:hidden"
          icon={Search01Icon}
          heading={<h2>Nothing here matches</h2>}
          actions={
            <Button variant="outline" size="lg" onClick={clear}>
              Clear search and filters
            </Button>
          }
        >
          Try other words or filters, or{" "}
          <Link href="/docs/modules" className="text-foreground underline">
            build it yourself
          </Link>
          .
        </EmptyState>
      )}
    </div>
  )
}
