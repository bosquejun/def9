/** The first whole character. One such as an emoji is longer than one unit. */
const firstOf = (word = "") => [...word][0] ?? ""

/** "AC" for Acme Corp, "O" for ops@example.test. */
export function initials(text: string) {
  const words = text.includes("@") ? [text] : text.trim().split(/\s+/)
  const last = words.length > 1 ? words.at(-1) : ""
  return (firstOf(words[0]) + firstOf(last)).toUpperCase()
}
