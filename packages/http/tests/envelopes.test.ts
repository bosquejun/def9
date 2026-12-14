import assert from "node:assert/strict"
import { test } from "node:test"

import {
  errorResponse,
  readQueryRequest,
  requestEnvelopeSchema,
  responseEnvelopeSchema,
  successResponse,
} from "@def9/http"

test("normalizes a Fetch query into the request envelope", () => {
  const envelope = readQueryRequest(
    new Request("https://example.test/api/v1/feedbacks/get-top?limit=2")
  )
  assert.deepEqual(envelope, {
    method: "GET",
    pathname: "/api/v1/feedbacks/get-top",
    input: { limit: "2" },
  })
  assert.equal(
    requestEnvelopeSchema.safeParse({ method: "GET" }).success,
    false
  )
})

test("serializes success with optional pagination metadata", async () => {
  const response = successResponse([{ title: "Dark mode" }], {
    pagination: { nextCursor: null, hasMore: false, total: 1 },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(responseEnvelopeSchema.parse(await response.json()), {
    data: [{ title: "Dark mode" }],
    error: null,
    meta: { pagination: { nextCursor: null, hasMore: false, total: 1 } },
  })
  assert.deepEqual(await successResponse(null).json(), {
    data: null,
    error: null,
    meta: null,
  })
  assert.equal(responseEnvelopeSchema.safeParse({}).success, false)
  assert.throws(() => successResponse(undefined))
})

test("serializes errors with their HTTP status and a matching request ID", async () => {
  const details = { issues: [{ path: ["limit"] }] }
  const response = errorResponse(
    400,
    "VALIDATION_FAILED",
    "Invalid input",
    details
  )
  const envelope = responseEnvelopeSchema.parse(await response.json())
  assert.equal(response.status, 400)
  assert.deepEqual(envelope, {
    data: null,
    error: {
      code: "VALIDATION_FAILED",
      message: "Invalid input",
      details,
      requestId: response.headers.get("x-request-id"),
    },
    meta: null,
  })
  assert.match(envelope.error.requestId, /^req_[A-Za-z0-9_-]{21}$/)
  assert.throws(() => errorResponse(200, "VALIDATION_FAILED", "Invalid input"))
  assert.equal(
    responseEnvelopeSchema.safeParse({ data: null, error: envelope.error })
      .success,
    false
  )
})
