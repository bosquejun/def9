import { createId } from "@def9/core"
import { paginationMetaSchema } from "@def9/core/adapters"
import { z } from "zod"

import { jsonSchema, queryInput } from "./json-value.ts"

export const requestEnvelopeSchema = z.strictObject({
  method: z.string().min(1),
  pathname: z.string(),
  input: jsonSchema,
})

const successMetaSchema = z.strictObject({
  pagination: paginationMetaSchema,
})

export const successEnvelopeSchema = z.strictObject({
  data: z.unknown().nonoptional(),
  error: z.null(),
  meta: successMetaSchema.nullable(),
})

export const errorEnvelopeSchema = z.strictObject({
  data: z.null(),
  error: z.strictObject({
    code: z.string().min(1),
    message: z.string(),
    details: z.unknown().nonoptional(),
    requestId: z.string().min(1),
  }),
  meta: z.null(),
})

export const responseEnvelopeSchema = z.union([
  successEnvelopeSchema,
  errorEnvelopeSchema,
])

export type RequestEnvelope = z.infer<typeof requestEnvelopeSchema>
export type ResponseEnvelope = z.infer<typeof responseEnvelopeSchema>
export type SuccessEnvelope = z.infer<typeof successEnvelopeSchema>
export type ErrorEnvelope = z.infer<typeof errorEnvelopeSchema>

const errorStatusSchema = z.int().min(400).max(599)

export function readQueryRequest(
  request: Pick<Request, "method" | "url">
): RequestEnvelope {
  const url = new URL(request.url, "http://localhost")
  return requestEnvelopeSchema.parse({
    method: request.method,
    pathname: url.pathname,
    input: queryInput(url),
  })
}

export function successResponse(
  data: unknown,
  meta: SuccessEnvelope["meta"] = null,
  init?: ResponseInit
) {
  const envelope = successEnvelopeSchema.parse({ data, error: null, meta })
  return Response.json(envelope, init)
}

export function errorResponse(
  status: number,
  code: ErrorEnvelope["error"]["code"],
  message: ErrorEnvelope["error"]["message"],
  details?: ErrorEnvelope["error"]["details"],
  requestId = createId("req")
) {
  const envelope = errorEnvelopeSchema.parse({
    data: null,
    error: { code, message, details: details ?? null, requestId },
    meta: null,
  })
  return Response.json(envelope, {
    status: errorStatusSchema.parse(status),
    headers: { "x-request-id": requestId },
  })
}
