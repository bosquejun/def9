/** Formats for the person's own language and time zone. */
export const formatDate = (date: string | Date) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" })

/** "AC" for Acme Corp, "O" for ops@example.test. */
export function initials(text: string) {
  if (text.includes("@")) return text.charAt(0).toUpperCase()
  const words = text.trim().split(/\s+/)
  const letters =
    words.length > 1 ? words[0][0] + words.at(-1)![0] : words[0][0]
  return letters.toUpperCase()
}
