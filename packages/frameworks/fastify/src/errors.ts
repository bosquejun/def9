import { errorResponse } from "@def9/http"
import type { FastifyInstance, FastifyReply, FastifyRequest } from "fastify"
import { STATUS_CODES } from "node:http"
import type { Socket } from "node:net"

export async function sendResponse(
  response: Response,
  reply: FastifyReply,
  stream = false
) {
  reply.code(response.status)
  response.headers.forEach((value, name) => {
    if (name !== "set-cookie" && !(stream && reply.hasHeader(name)))
      reply.header(name, value)
  })
  const cookies = response.headers.getSetCookie()
  if (cookies.length) reply.header("set-cookie", cookies)
  if (stream) {
    // This is the handler's Fetch response, not the incoming request body.
    // The handler sets the media type and disposition. Escaping would corrupt the bytes.
    // nosemgrep: javascript.express.security.audit.xss.direct-response-write.direct-response-write
    return reply.send(response.body ?? undefined)
  }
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
  return sendHostResponse(
    request,
    reply,
    errorResponse(status, code, message),
    err
  )
}

/** Sends what the host answers itself, and logs it as operations are logged. */
export function sendHostResponse(
  request: FastifyRequest,
  reply: FastifyReply,
  response: Response,
  err?: unknown
) {
  const { status } = response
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

/** Answers what isn't valid HTTP or took too long to arrive, where there is no request to reply to. */
export function sendClientError(
  this: FastifyInstance,
  error: Error & { code?: string },
  socket: Socket
) {
  if (error.code === "ECONNRESET" || !socket.writable) {
    socket.destroy()
    return
  }
  const [status, code, message] =
    error.code === "ERR_HTTP_REQUEST_TIMEOUT"
      ? ([
          408,
          "REQUEST_TIMEOUT",
          "The request took too long to arrive",
        ] as const)
      : error.code === "HPE_HEADER_OVERFLOW"
        ? ([
            431,
            "HEADERS_TOO_LARGE",
            "The request headers are too large",
          ] as const)
        : ([400, "INVALID_REQUEST", "The request is invalid"] as const)
  void writeResponse(socket, errorResponse(status, code, message))
  this.log.info({ status, code: error.code }, `Invalid HTTP request ${status}`)
}

async function writeResponse(socket: Socket, response: Response) {
  const body = await response.text()
  const headers = {
    ...Object.fromEntries(response.headers),
    "content-length": String(Buffer.byteLength(body)),
    connection: "close",
  }
  socket.end(
    [
      `HTTP/1.1 ${response.status} ${STATUS_CODES[response.status]}`,
      ...Object.entries(headers).map(([name, value]) => `${name}: ${value}`),
      "",
      body,
    ].join("\r\n")
  )
}
