/** How many times a year each period comes round. */
const perYear: Record<string, number> = {
  day: 365,
  week: 52,
  month: 12,
  year: 1,
}

/** What a subscription brings in per month, whatever period it is paid for. */
export function monthlyAmount(subscription: {
  amount: number | null
  interval: string | null
  intervalCount: number
}) {
  const { amount, interval, intervalCount } = subscription
  if (amount === null || interval === null) return 0
  return (amount * (perYear[interval] ?? 0)) / intervalCount / 12
}
