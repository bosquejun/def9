// Which cards the search and the filters at /directory leave on the page. How
// they look is in components/directory.

/** What can be looked up about a card. */
export type CardFacts = {
  /** Module, Extension or Adapter. */
  type: string
  category: string
  /** What the search looks through. */
  text: string
}

export type Filters = {
  search: string
  type?: string | undefined
  category?: string | undefined
}

export const noFilters: Filters = { search: "" }

const words = (text: string) =>
  text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []

/** Whether a card fits the filters and has every word of the search. */
export function matches(
  card: CardFacts,
  { search, type, category }: Filters
): boolean {
  const text = card.text.toLowerCase()
  return (
    (!type || card.type === type) &&
    (!category || card.category === category) &&
    words(search).every((word) => text.includes(word))
  )
}

/** The filters as the end of the page's address, empty when there are none. */
export function queryOf({ search, type, category }: Filters): string {
  const params = new URLSearchParams()
  if (search.trim()) params.set("search", search.trim())
  if (type) params.set("type", type.toLowerCase())
  if (category) params.set("category", category.toLowerCase())
  const query = params.toString()
  return query && `?${query}`
}

/**
 * The filters in an address. Anyone can edit one, so it leaves out a type or a
 * category that no card has.
 */
export function filtersIn(query: string, cards: readonly CardFacts[]): Filters {
  const params = new URLSearchParams(query)
  const known = (field: "type" | "category") => {
    const value = params.get(field)?.toLowerCase()
    return cards.find((card) => card[field].toLowerCase() === value)?.[field]
  }
  return {
    search: params.get("search") ?? "",
    type: known("type"),
    category: known("category"),
  }
}
