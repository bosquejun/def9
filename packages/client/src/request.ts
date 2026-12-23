import {
  createId,
  Def9Error,
  idempotencyHeader,
  type PageMeta,
} from "@def9/core"
import {
  QueryInputError,
  writeQuery,
  type OperationRoute,
} from "@def9/http/routes"
import { z } from "zod"

import { untilAnswered } from "./retry.ts"
import type { IdempotentCallOptions } from "./types.ts"

/** Sends requests to one app. */
export type Transport = {
  baseUrl: string
  fetch?: typeof globalThis.fetch
  headers?: HeadersInit | (() => HeadersInit | Promise<HeadersInit>)
}

// Unlike the server's own envelope schemas, these let a newer server add fields.
const successSchema = z.object({
  data: z.union([z.looseObject({}), z.array(z.looseObject({}))]),
  error: z.null(),
  meta: z
    .object({
      pagination: z.object({
        nextCursor: z.string().nullable(),
        hasMore: z.boolean(),
        total: z.number().optional(),
      }),
    })
    .nullable(),
})
const failureSchema = z.object({
  error: z.object({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown(),
    requestId: z.string().optional(),
  }),
})

/** Also for a proxy that answers while the app behind it is down. */
const unreachable = "The server could not be reached. Try again in a moment."

function kindOfStatus(status: number): Def9Error["kind"] {
  switch (status) {
    case 401:
      return "unauthenticated"
    case 403:
      return "forbidden"
    case 404:
      return "not_found"
    case 409:
      return "conflict"
    case 422:
      return "unprocessable_entity"
    case 429:
      return "rate_limited"
    case 502:
    case 503:
    case 504:
      return "unavailable"
  }
  return status >= 400 && status < 500 ? "bad_request" : "internal"
}

/** A failure found before sending, shaped like the server's answer to bad input. */
function invalidInput(operation: string, field: string, message: string) {
  return new Def9Error({
    code: "VALIDATION_FAILED",
    kind: "bad_request",
    message: "Invalid input",
    details: { issues: [{ code: "custom", path: [field], message }] },
    operation,
  })
}

function itemPath(operation: string, id: unknown) {
  // A URL resolves dot segments, which would address another route.
  if (typeof id === "string" && id !== "" && id !== "." && id !== "..") {
    try {
      return `/${encodeURIComponent(id)}`
    } catch {
      // Text that isn't valid Unicode has no URL form.
    }
  }
  throw invalidInput(operation, "id", "Expected an ID")
}

function isFields(input: unknown): input is Record<string, unknown> {
  return typeof input === "object" && input !== null && !Array.isArray(input)
}

/** Splits an input between the path, the query string, and the body. */
function writeRequest(
  operation: string,
  route: OperationRoute,
  input: unknown
) {
  let path = route.pathname
  let rest = input
  if (route.item) {
    const { id, ...fields } = isFields(input) ? input : {}
    path += itemPath(operation, id)
    rest = fields
  }
  if (route.method === "GET") {
    try {
      const query = writeQuery(isFields(rest) ? rest : {}).toString()
      return { path: query ? `${path}?${query}` : path }
    } catch (failure) {
      if (!(failure instanceof QueryInputError)) throw failure
      throw invalidInput(operation, failure.field, failure.message)
    }
  }
  const empty =
    rest === undefined ||
    (isFields(rest) &&
      Object.values(rest).every((value) => value === undefined))
  return { path, body: empty ? undefined : JSON.stringify(rest) }
}

function retryAfter(response: Response) {
  const seconds = Number(response.headers.get("retry-after") ?? Number.NaN)
  return Number.isFinite(seconds) && seconds >= 0 ? seconds : undefined
}

/** Reads the envelope of an answer, and throws the failure it reports. */
function readResponse(
  operation: string,
  paginated: boolean,
  response: Response,
  text: string
) {
  const { status } = response
  const requestId = response.headers.get("x-request-id") ?? undefined
  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    // Reported below, as any other answer that isn't an envelope.
  }
  if (response.ok) {
    const success = successSchema.safeParse(body)
    if (success.success && (!paginated || success.data.meta)) {
      const { data, meta } = success.data
      return { data, meta: meta satisfies PageMeta | null }
    }
  } else {
    const failure = failureSchema.safeParse(body)
    if (failure.success) {
      const { code, message, details } = failure.data.error
      throw new Def9Error({
        code,
        kind: kindOfStatus(status),
        message,
        // JSON has no undefined, which is what an in-process call reports.
        details: details ?? undefined,
        operation,
        retryAfterSeconds: retryAfter(response),
        status,
        requestId: failure.data.error.requestId ?? requestId,
      })
    }
  }
  const kind = response.ok ? "internal" : kindOfStatus(status)
  throw new Def9Error({
    code: "INVALID_RESPONSE",
    kind,
    message:
      kind === "unavailable"
        ? unreachable
        : `Expected a Def9 response, but got something else with status ${status}`,
    operation,
    retryAfterSeconds: retryAfter(response),
    status,
    requestId,
  })
}

export type Target = {
  operation: string
  route: OperationRoute
  paginated: boolean
  /** Whether the app answers the same request twice without running it twice. */
  idempotent: boolean
}

/** Sends one operation and returns its data and metadata. */
export async function send(
  { baseUrl, headers: shared, fetch }: Transport,
  { operation, route, paginated, idempotent }: Target,
  input: unknown,
  { signal, headers: own, idempotencyKey }: IdempotentCallOptions = {}
) {
  const { path, body } = writeRequest(operation, route, input)
  if (!baseUrl.includes("://") && !fetch && !("location" in globalThis)) {
    throw new Error(
      "Set baseUrl in createClient(), such as https://example.com. Only a browser page has an address of its own."
    )
  }
  const headers = new Headers(
    typeof shared === "function" ? await shared() : shared
  )
  new Headers(own).forEach((value, name) => headers.set(name, value))
  headers.set("accept", "application/json")
  if (body !== undefined) headers.set("content-type", "application/json")

  async function attempt() {
    let response: Response
    let text: string
    try {
      // Looked up per call, so a test or a tracer can replace the global.
      response = await (fetch ?? globalThis.fetch)(baseUrl + path, {
        method: route.method,
        headers,
        body,
        signal,
      })
      text = await response.text()
    } catch (cause) {
      if (signal?.aborted) throw signal.reason
      throw new Def9Error({
        code: "NETWORK_ERROR",
        kind: "unavailable",
        message: unreachable,
        operation,
        cause,
      })
    }
    return readResponse(operation, paginated, response, text)
  }

  if (idempotencyKey !== undefined) {
    headers.set(idempotencyHeader, idempotencyKey)
  }
  if (!idempotent) return attempt()
  if (!headers.has(idempotencyHeader)) {
    headers.set(idempotencyHeader, createId())
  }
  return untilAnswered(attempt, signal)
}
