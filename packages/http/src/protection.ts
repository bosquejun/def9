import { createId } from "@def9/core"

import { errorResponse } from "./envelopes.ts"
import { restRequestHeaders } from "./rest/headers.ts"

/** What the rules read from a request, whichever framework received it. */
export type HostRequest = {
  method: string
  /** The path and query, as in Node's `request.url`. */
  url: string
  /** The Host the caller asked for, or the one a trusted proxy reported. */
  host: string
  /** Whether the caller used HTTPS, directly or through a trusted proxy. */
  secure: boolean
  headers: {
    origin?: string
    "access-control-request-method"?: string
  }
}

export type HostProtectionOptions = {
  /**
   * The address the server listens on, when callers reach it directly. A
   * local one then only answers to local names. Leave it out behind a trusted
   * proxy, which decides which names work.
   */
  listenHost?: string
  /** The trusted origins, from `security.allowedOrigins`. */
  allowedOrigins?: readonly string[]
  /** Whether pages on `allowedOrigins` may call the app, from `security.cors`. */
  cors?: boolean
  /** Where the API reference is. It runs its own scripts. */
  docsPrefix?: string
}

/** The hostname in a Host header or listen address, or undefined when malformed. */
function hostnameOf(host: string) {
  const address = /^[^[]*:.*:/.test(host) ? `[${host}]` : host
  return URL.canParse(`http://${address}`)
    ? new URL(`http://${address}`).hostname
    : undefined
}

function isLocal(hostname: string | undefined) {
  return (
    hostname !== undefined &&
    (hostname === "localhost" ||
      hostname.endsWith(".localhost") ||
      /^127\.\d+\.\d+\.\d+$/.test(hostname) ||
      hostname === "[::1]")
  )
}

/** On every response, whatever it is. */
const browserHeaders = {
  "x-content-type-options": "nosniff",
  "x-frame-options": "DENY",
  "referrer-policy": "no-referrer",
  "cross-origin-resource-policy": "same-origin",
}

/**
 * The headers of the admin, and of other pages a module ships. Only the app's
 * own files and API, so injected markup can't load or send anything.
 */
export const pageHeaders = {
  ...browserHeaders,
  "content-security-policy": [
    "default-src 'none'",
    "script-src 'self'",
    "style-src 'self'",
    "font-src 'self'",
    "img-src 'self' data:",
    "manifest-src 'self'",
    "connect-src 'self'",
    "form-action 'self'",
    "base-uri 'none'",
    "frame-ancestors 'none'",
  ].join("; "),
}

/** Response headers that scripts on other origins can't read unless named. */
const exposedHeaders = "x-request-id, retry-after, idempotent-replayed"

const preflightHeaders = {
  "access-control-allow-methods": "GET, POST, PUT, PATCH, DELETE",
  "access-control-allow-headers": [
    "content-type",
    ...restRequestHeaders.filter(
      // Browsers set these themselves, so pages never ask to send them.
      (name) =>
        !["cookie", "origin", "sec-fetch-site", "user-agent"].includes(name)
    ),
  ].join(", "),
  // Browsers ask again after 10 minutes, so a removed origin stops soon.
  "access-control-max-age": "600",
}

/**
 * The browser protections every host applies, so each framework adapter
 * enforces the same ones. Call it before routing. Set `headers` on the
 * response, whichever route answers, and send `response` instead of routing
 * when there is one.
 */
export function createHostProtection({
  listenHost,
  allowedOrigins = [],
  cors = false,
  docsPrefix,
}: HostProtectionOptions = {}) {
  // A site can point its own name at 127.0.0.1 to reach a server that only
  // listens locally.
  const localOnly = listenHost !== undefined && isLocal(hostnameOf(listenHost))
  const allowedHosts = new Set(
    allowedOrigins.map((origin) => new URL(origin).hostname)
  )

  function securityHeaders({ url, secure }: HostRequest) {
    const [path] = url.split("?")
    const docs =
      docsPrefix !== undefined &&
      (path === docsPrefix || path.startsWith(`${docsPrefix}/`))
    return {
      ...browserHeaders,
      // The API reference runs its own scripts, which default-src would block.
      "content-security-policy": docs
        ? "frame-ancestors 'none'"
        : "default-src 'none'; frame-ancestors 'none'",
      ...(secure && { "strict-transport-security": "max-age=31536000" }),
    }
  }

  return (
    request: HostRequest
  ): { headers: Record<string, string>; response?: Response } => {
    const headers: Record<string, string> = securityHeaders(request)
    if (localOnly) {
      const hostname = hostnameOf(request.host)
      if (!isLocal(hostname) && !allowedHosts.has(hostname ?? "")) {
        return {
          headers,
          response: errorResponse(
            403,
            "HOST_NOT_ALLOWED",
            "This server only answers to localhost. Behind a proxy, set trustProxy. To use another name, add its origin to security.allowedOrigins."
          ),
        }
      }
    }
    if (!cors) return { headers }

    // Also on refusals, so a cache never gives one origin another's answer.
    headers.vary = "Origin"
    const { origin } = request.headers
    if (!origin || !allowedOrigins.includes(origin)) return { headers }
    headers["access-control-allow-origin"] = origin
    headers["access-control-allow-credentials"] = "true"
    headers["access-control-expose-headers"] = exposedHeaders

    const preflight =
      request.method === "OPTIONS" &&
      request.headers["access-control-request-method"] !== undefined
    if (!preflight) return { headers }
    return {
      headers,
      response: new Response(null, {
        status: 204,
        headers: { ...preflightHeaders, "x-request-id": createId("req") },
      }),
    }
  }
}

export type HostProtection = ReturnType<typeof createHostProtection>
