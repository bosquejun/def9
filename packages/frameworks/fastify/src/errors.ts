import { errorResponse } from "@def9/http"
import type { FastifyReply, FastifyRequest } from "fastify"

export async function sendResponse(response: Response, reply: FastifyReply) {
  reply.code(response.status)
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie") reply.header(name, value)
  })
  const cookies = response.headers.getSetCookie()
  if (cookies.length) reply.header("set-cookie", cookies)
  return reply.send(await response.text())
}

/** Answers a request that never reached an operation, and logs its request ID. */
export function sendError(
  request: FastifyRequest,
  reply: FastifyReply,
  status: number,
  code: string,
  message: string,
  err?: unknown
) {
  const response = errorResponse(status, code, message)
  const [path] = request.url.split("?")
  request.log[status < 500 ? "info" : "error"](
    {
      method: request.method,
      path,
      status,
      requestId: response.headers.get("x-request-id"),
      ...(err === undefined ? {} : { err }),
    },
    `${request.method} ${path} ${status}`
  )
  return sendResponse(response, reply)
}

/** Maps the request errors Fastify raises to the API's own, or returns undefined. */
export function describeRequestError(
  error: unknown
): [status: number, code: string, message: string] | undefined {
  if (!(error instanceof Error) || !("code" in error)) return undefined
  switch (error.code) {
    case "FST_ERR_CTP_INVALID_JSON_BODY":
    case "FST_ERR_CTP_EMPTY_JSON_BODY":
      return [400, "INVALID_JSON", "Expected a valid JSON body"]
    case "FST_ERR_CTP_INVALID_MEDIA_TYPE":
      return [415, "UNSUPPORTED_MEDIA_TYPE", "Expected a JSON request body"]
    case "FST_ERR_CTP_BODY_TOO_LARGE":
      return [413, "PAYLOAD_TOO_LARGE", "The request body is too large"]
    case "FST_ERR_MAX_PARAM_LENGTH":
      return [414, "URI_TOO_LONG", "The ID in the URL is too long"]
    case "FST_ERR_BAD_URL":
      return [400, "INVALID_URL", "The URL is malformed"]
  }
  const status = "statusCode" in error ? Number(error.statusCode) : 500
  return status >= 400 && status < 500
    ? [status, "INVALID_REQUEST", "The request is invalid"]
    : undefined
}

/** Answers any error outside an operation without revealing what went wrong. */
export function sendHostError(
  error: unknown,
  request: FastifyRequest,
  reply: FastifyReply
) {
  const known = describeRequestError(error)
  return known
    ? sendError(request, reply, ...known)
    : sendError(request, reply, 500, "INTERNAL", "Internal server error", error)
}
