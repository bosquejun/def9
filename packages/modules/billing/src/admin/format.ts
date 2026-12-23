import { formatMoney } from "../client/index.ts"

/** Formats for the person's own language and time zone. */
export const formatDate = (date: string) =>
  new Date(date).toLocaleDateString(undefined, { dateStyle: "medium" })

export const formatDateTime = (date: string) =>
  new Date(date).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  })

export const formatCount = (count: number) => count.toLocaleString()

/** "1 customer" or "3 customers". */
export const countOf = (count: number, one: string, many = `${one}s`) =>
  `${formatCount(count)} ${count === 1 ? one : many}`

/** "$19 a month". Null for an amount that isn't fixed, such as by usage. */
export function priceText({
  amount,
  currency,
  interval,
}: {
  amount: number | null
  currency: string
  interval: "month" | "year" | null
}) {
  if (amount === null) return null
  const money = formatMoney({ amount, currency })
  return interval ? `${money} a ${interval}` : money
}
