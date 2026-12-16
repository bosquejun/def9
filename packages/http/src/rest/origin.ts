import type { RestRequest } from "./dispatch.ts"

/**
 * Whether a write may come from the page that sent it. A browser attaches the
 * session cookie to requests other sites start, so those are refused. Clients
 * that aren't browsers send neither header and pass.
 */
export function isAllowedOrigin(
  request: RestRequest,
  url: URL,
  allowedOrigins: readonly string[]
) {
  const origin = request.headers?.get("origin")
  if (origin && allowedOrigins.includes(origin)) return true
  // Set by the browser itself, so it holds behind a proxy that changes Host.
  const site = request.headers?.get("sec-fetch-site")
  if (site) return site === "same-origin" || site === "none"
  if (!origin) return true
  if (!URL.canParse(origin)) return false
  // Only hosts are compared: behind a proxy the app may see http for https.
  return new URL(origin).host === url.host
}
