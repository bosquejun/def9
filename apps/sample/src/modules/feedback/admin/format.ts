/** Formats for the person's own language and time zone. */
export const formatCount = (count: number) => count.toLocaleString()

export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" })

export const formatDateTime = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  })
