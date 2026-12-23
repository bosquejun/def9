import { isLoopback } from "../../env.ts"

type Rules = {
  appUrl: string | undefined
  returnOrigins: readonly string[]
  /** With a live key, nobody is sent to an address the config doesn't list. */
  live: boolean
}

/**
 * Where Stripe sends someone back to. Null for an address the config doesn't
 * allow, because anyone could otherwise use a link to this app, and a real
 * payment page, to bring people to a site of their own.
 */
export function returnAddress(
  returnTo: string | undefined,
  { appUrl, returnOrigins, live }: Rules
) {
  // Browsers read "//evil.example" and "/\evil.example" as another site, so the
  // address is resolved first and its origin checked after.
  const url = URL.parse(returnTo ?? appUrl ?? "", appUrl)
  if (!url || url.username || url.password) return null
  if (url.protocol !== "https:" && url.protocol !== "http:") return null
  const allowed =
    (appUrl !== undefined && url.origin === new URL(appUrl).origin) ||
    returnOrigins.includes(url.origin) ||
    (!live && isLoopback(url))
  return allowed ? url : null
}

/** Adds how it went, so the page can greet someone who comes back. */
export function withOutcome(
  url: URL,
  outcome: "subscribed" | "canceled" | "changed" | "updated"
) {
  const address = new URL(url)
  address.searchParams.set("billing", outcome)
  return address.href
}
