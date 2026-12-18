/** Formats for the person's own language and time zone. */
export const formatDate = (date: string | Date) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" })
