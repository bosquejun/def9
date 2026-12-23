/** Stripe counts time in seconds since 1970. */
export function fromUnix(seconds: number): string
export function fromUnix(seconds: number | null | undefined): string | null
export function fromUnix(seconds: number | null | undefined) {
  return typeof seconds === "number"
    ? new Date(seconds * 1000).toISOString()
    : null
}
