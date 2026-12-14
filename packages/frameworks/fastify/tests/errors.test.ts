import assert from "node:assert/strict"
import { test } from "node:test"
import { z } from "zod"

import { errorEnvelopeSchema, responseEnvelopeSchema } from "@def9/http"

import { createHost } from "./support/feedback.ts"

test("Fastify forwards REST validation errors and request IDs", async (t) => {
  const app = createHost(t)
  const response = await app.inject("/api/v1/feedbacks?limit=3")
  const { error } = errorEnvelopeSchema.parse(response.json())
  assert.equal(response.statusCode, 400)
  assert.equal(error.code, "VALIDATION_FAILED")
  const details = z
    .object({ issues: z.array(z.object({ path: z.array(z.string()) })) })
    .parse(error.details)
  assert.deepEqual(details.issues[0].path, ["limit"])
  assert.equal(response.headers["x-request-id"], error.requestId)
})

test("Fastify scopes the REST fallback to the module", async (t) => {
  const app = createHost(t)
  app.get("/health", async () => ({ ok: true }))

  for (const request of [
    { method: "GET", url: "/api/v1/feedbacks/unknown" },
    { method: "GET", url: "/api/v1/feedbacks/getTop" },
  ]) {
    const response = await app.inject(request)
    assert.equal(response.statusCode, 404)
    assert.equal(
      errorEnvelopeSchema.parse(response.json()).error.code,
      "NOT_FOUND"
    )
  }

  const unsupported = await app.inject({
    method: "POST",
    url: "/api/v1/feedbacks",
  })
  assert.equal(unsupported.statusCode, 405)
  assert.equal(unsupported.headers.allow, "GET")
  assert.equal(
    errorEnvelopeSchema.parse(unsupported.json()).error.code,
    "METHOD_NOT_ALLOWED"
  )

  assert.deepEqual((await app.inject("/health")).json(), { ok: true })
  assert.equal((await app.inject("/api/feedbacks")).statusCode, 404)
})

test("Fastify returns an opaque REST error for invalid handler output", async (t) => {
  // @ts-expect-error The runner must reject invalid handler output at runtime.
  const app = createHost(t, () => [{ internalId: "private" }])
  const response = await app.inject("/api/v1/feedbacks")
  assert.equal(response.statusCode, 500)
  assert.deepEqual(responseEnvelopeSchema.parse(response.json()), {
    data: null,
    error: {
      code: "INTERNAL",
      message: "Internal server error",
      details: null,
      requestId: response.headers["x-request-id"],
    },
    meta: null,
  })
})
