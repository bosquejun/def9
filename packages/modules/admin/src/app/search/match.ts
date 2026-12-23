/** Lowercase and without accents, as the server compares records. */
export const fold = (value: string) =>
  value.normalize("NFKD").replace(/\p{M}/gu, "").toLowerCase().trim()

/**
 * How well an entry matches, higher first, or 0 when it doesn't. Every word
 * typed must appear in the label or a keyword.
 */
export function score(
  term: string,
  label: string,
  keywords: readonly string[] = []
) {
  const query = fold(term)
  if (!query) return 1
  const name = fold(label)
  if (name.startsWith(query)) return 5
  const words = name.split(/\s+/)
  if (words.some((word) => word.startsWith(query))) return 4
  if (name.includes(query)) return 3
  const all = [name, ...keywords.map(fold)].join(" ")
  return query.split(/\s+/).every((word) => all.includes(word)) ? 2 : 0
}

/** The part of a label that matched, to set it apart: [before, match, after]. */
export function highlight(label: string, term: string) {
  const query = fold(term)
  // Folding can change lengths, and then positions no longer line up.
  const name = fold(label)
  const start = query && name.length === label.length ? name.indexOf(query) : -1
  if (start < 0) return [label, "", ""] as const
  const end = start + query.length
  return [
    label.slice(0, start),
    label.slice(start, end),
    label.slice(end),
  ] as const
}
