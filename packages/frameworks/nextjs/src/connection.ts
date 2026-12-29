import { isIP } from "node:net"

import type { Connection } from "@def9/http"

import { proxyList } from "./options.ts"

/**
 * Stands for every visitor whose address nobody vouches for. They share one
 * limit, because without an address there would be none.
 */
export const unknownAddress = "0.0.0.0"

const first = (value: string | null) => value?.split(",")[0].trim() || undefined

/**
 * Reads who sent a request from its headers, which is all Next.js passes on.
 * It keeps an `X-Forwarded-For` the caller made up, so the address counts only
 * on Vercel, which overwrites the header, or behind a proxy the app names.
 */
export function createConnectionReader({
  trustProxy,
  onVercel,
}: {
  trustProxy: readonly string[]
  onVercel: boolean
}) {
  const isProxy = proxyList(trustProxy)
  const trusted = onVercel || trustProxy.length > 0

  function addressOf(forwarded: string | null) {
    if (!trusted || !forwarded) return unknownAddress
    const addresses = forwarded.split(",").map((address) => address.trim())
    // Each proxy adds the address it was called from at the end, so the last
    // one that isn't a proxy is the caller. Anything before it is a claim.
    const address = onVercel
      ? addresses[0]
      : addresses.findLast((entry) => !isIP(entry) || !isProxy(entry))
    return address && isIP(address) ? address : unknownAddress
  }

  return (headers: Pick<Headers, "get">): Connection => ({
    host:
      (trusted && first(headers.get("x-forwarded-host"))) ||
      headers.get("host") ||
      "localhost",
    secure: first(headers.get("x-forwarded-proto")) === "https",
    ip: addressOf(headers.get("x-forwarded-for")),
  })
}
