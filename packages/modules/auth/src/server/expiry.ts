const hourMs = 60 * 60 * 1000

export function hoursFromNow(hours: number) {
  return new Date(Date.now() + hours * hourMs).toISOString()
}

export const daysFromNow = (days: number) => hoursFromNow(days * 24)

/** Whether a stored expiry has passed. An unreadable date counts as expired. */
export function isExpired(expiresAt: string) {
  return !(Date.parse(expiresAt) > Date.now())
}
