import type { Logger, ModuleRunner } from "@def9/core/server"

import { errorResponse } from "./envelopes.ts"
import { createHealthHandler, healthPath } from "./health.ts"
import {
  createHostProtection,
  type HostProtectionOptions,
} from "./protection.ts"
import { createRestAdapter, type RestAdapterOptions } from "./rest/adapter.ts"

/** The largest request body a host accepts, in bytes. */
const maxBodyBytes = 1024 * 1024

/** What the host knows about a request that the request itself can't be trusted with. */
export type Connection = {
  /** The Host the caller asked for, or the one a trusted proxy reported. */
  host: string
  /** Whether the caller used HTTPS, directly or through a trusted proxy. */
  secure: boolean
  /** The caller's IP address, for rate limits. */
  ip?: string
}

export type FetchHostOptions = Omit<HostProtectionOptions, "docsPrefix"> &
  Pick<RestAdapterOptions, "onError" | "secureCookies"> & {
    logger: Logger
    /** Throws the reason when the app can't serve requests. */
    checkHealth?: () => Promise<void>
  }

/** Creates every module's REST adapter, and refuses two that serve the same prefix. */
export function createRestAdapters(
  modules: readonly ModuleRunner[],
  options: RestAdapterOptions
) {
  const owners = new Map<string, string>()
  return modules.map((runner) => {
    const adapter = createRestAdapter(runner, options)
    for (const { prefix, routes } of adapter.scopes) {
      if (!routes.length) continue
      const owner = owners.get(prefix)
      if (owner) {
        throw new Error(
          `Modules ${owner} and ${runner.id} both serve ${prefix}. Set api.baseSegment in one of their contracts.`
        )
      }
      owners.set(prefix, runner.id)
    }
    return adapter
  })
}

/** Reads a body up to the limit, or returns undefined when it is larger. */
async function readBody(request: Request) {
  if (Number(request.headers.get("content-length")) > maxBodyBytes) {
    return undefined
  }
  if (!request.body) return ""
  // A webhook's signature fits the exact text, byte order mark included.
  const decoder = new TextDecoder("utf-8", { ignoreBOM: true })
  let text = ""
  let size = 0
  for await (const chunk of request.body) {
    size += chunk.byteLength
    if (size > maxBodyBytes) return undefined
    text += decoder.decode(chunk, { stream: true })
  }
  return text + decoder.decode()
}

function isDecodable(pathname: string) {
  try {
    decodeURIComponent(pathname)
    return true
  } catch {
    return false
  }
}

const isJson = (type: string | null) =>
  /^application\/json\s*(?:;|$)/i.test(type ?? "")

/**
 * Serves an app to a host that hands over web requests and sends web
 * responses, such as a Next.js Route Handler. It answers the health check,
 * every operation, and anything else with an error, and applies the browser
 * protections to all of them.
 */
export function createFetchHost(
  modules: readonly ModuleRunner[],
  {
    logger,
    checkHealth = async () => {},
    onError,
    secureCookies,
    listenHost,
    allowedOrigins,
    cors,
  }: FetchHostOptions
) {
  const adapters = createRestAdapters(modules, {
    onError,
    secureCookies,
    allowedOrigins,
  })
  const protect = createHostProtection({ listenHost, allowedOrigins, cors })
  const answerHealth = createHealthHandler({ check: checkHealth, logger })
  const scopes = adapters
    .flatMap((adapter) =>
      adapter.scopes
        .filter(({ routes }) => routes.length)
        .map((scope) => ({ ...scope, adapter }))
    )
    // The longest prefix first, so a feature's own one wins.
    .sort((first, second) => second.prefix.length - first.prefix.length)

  /** Answers a request that never reached an operation, and logs it as operations are logged. */
  function refuse(request: Request, path: string, response: Response) {
    const { status } = response
    logger.info(`${request.method} ${path} ${status}`, {
      method: request.method,
      path,
      status,
      requestId: response.headers.get("x-request-id"),
    })
    return response
  }

  async function answer(
    request: Request,
    { pathname, search }: URL,
    { host, secure, ip }: Connection
  ) {
    if (pathname === healthPath) return answerHealth(request.method)
    if (!isDecodable(pathname)) {
      return refuse(
        request,
        pathname,
        errorResponse(400, "INVALID_URL", "The URL is malformed")
      )
    }
    const scope = scopes.find(
      ({ prefix }) => pathname === prefix || pathname.startsWith(`${prefix}/`)
    )
    if (!scope) {
      return refuse(
        request,
        pathname,
        errorResponse(404, "NOT_FOUND", "Route not found")
      )
    }
    const { adapter } = scope
    const url = `${secure ? "https" : "http"}://${host}${pathname}${search}`
    const kind = adapter.bodyKind(request.method, pathname)
    if (kind === "stream") {
      return adapter.handle({
        method: request.method,
        url,
        headers: request.headers,
        ip,
        raw: request,
      })
    }
    const body = await readBody(request)
    if (body === undefined) {
      return refuse(
        request,
        pathname,
        errorResponse(413, "PAYLOAD_TOO_LARGE", "The request body is too large")
      )
    }
    const webhook = kind === "text"
    const type = request.headers.get("content-type")
    if (!webhook && body && !isJson(type)) {
      return refuse(
        request,
        pathname,
        errorResponse(
          415,
          "UNSUPPORTED_MEDIA_TYPE",
          "Expected a JSON request body"
        )
      )
    }
    return adapter.handle({
      method: request.method,
      url,
      headers: request.headers,
      ip,
      // The adapter reads the text for a webhook, and otherwise the JSON,
      // unless `null` says that nothing was sent.
      body: webhook || isJson(type) ? body : null,
      json: async () => JSON.parse(body) as unknown,
      text: async () => body,
    })
  }

  return async (request: Request, connection: Connection) => {
    const url = new URL(request.url)
    const { headers, response } = protect({
      method: request.method,
      url: `${url.pathname}${url.search}`,
      host: connection.host,
      secure: connection.secure,
      headers: {
        origin: request.headers.get("origin") ?? undefined,
        "access-control-request-method":
          request.headers.get("access-control-request-method") ?? undefined,
      },
    })
    let answered: Response
    try {
      answered = response ?? (await answer(request, url, connection))
    } catch (err) {
      answered = errorResponse(500, "INTERNAL", "Internal server error")
      logger.error(`${request.method} ${url.pathname} 500`, {
        method: request.method,
        path: url.pathname,
        status: 500,
        requestId: answered.headers.get("x-request-id"),
        err,
      })
    }
    for (const [name, value] of Object.entries(headers)) {
      answered.headers.set(name, value)
    }
    return answered
  }
}

export type FetchHost = ReturnType<typeof createFetchHost>
