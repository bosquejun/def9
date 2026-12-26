/** Formats for the person's own language and time zone. */
export const formatDate = (date: string | Date) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" })

/** Where an organization opens, without the https:// in front. */
export const addressOf = (home: string, slug: string) =>
  `${home.replace(/^https?:\/\//, "")}/o/${slug}`
