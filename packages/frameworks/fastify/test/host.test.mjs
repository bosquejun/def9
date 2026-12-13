import assert from "node:assert/strict"
import { test } from "node:test"

import { mountFastify } from "@def9/fastify"
import { createRestAdapter, responseEnvelopeSchema } from "@def9/http"
import { defineContract, defineModule, query } from "def9"
import { createModuleRunner, defineHandlers } from "def9/server"
import Fastify from "fastify"
import { z } from "zod"

const feedback = defineModule({
  id: "feedback",
  contract: defineContract({
    operations: {
      getTop: query({
        auth: "public",
        collection: true,
        input: z.object({
          limit: z.coerce.number().int().min(1).max(2).default(2),
        }),
        output: z.array(z.object({ title: z.string() })),
      }),
    },
  }),
})

const records = [
  { title: "Dark mode", internalId: "draft-1" },
  { title: "CSV export", internalId: "draft-2" },
]

function createHost(t, getTop = ({ input }) => records.slice(0, input.limit)) {
  const app = Fastify()
  t.after(() => app.close())
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, { getTop })
  )
  mountFastify(app, createRestAdapter(runner))
  return app
}

test("Fastify serves a contract-derived route with the REST success envelope", async (t) => {
  const app = createHost(t)
  const response = await app.inject("/api/feedbacks?limit=1")
  assert.equal(response.statusCode, 200)
  assert.match(response.headers["content-type"], /^application\/json/)
  assert.deepEqual(responseEnvelopeSchema.parse(response.json()), {
    data: [{ title: "Dark mode" }],
  })
})

test("Fastify mounts singular, plural, and custom nested routes together", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  const operation = { auth: "public", input: z.object({}), output: z.string() }
  const module = defineModule({
    id: "feedback",
    identity: { singular: "response", plural: "responses" },
    contract: defineContract({
      operations: {
        list: query({ ...operation, collection: true }),
        current: query({ ...operation, singleton: true }),
        recent: query(operation),
      },
    }),
  })
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      list: () => "collection",
      current: () => "singleton",
      recent: () => "recent",
    })
  )
  mountFastify(
    app,
    createRestAdapter(runner, {
      operationPaths: { recent: "moderation/recent" },
    })
  )
  for (const [url, data] of [
    ["/api/responses", "collection"],
    ["/api/response", "singleton"],
    ["/api/responses/moderation/recent", "recent"],
  ]) {
    const response = await app.inject(url)
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), { data })
  }
})

test("Fastify forwards REST validation errors and request IDs", async (t) => {
  const app = createHost(t)
  const response = await app.inject("/api/feedbacks?limit=3")
  const { error } = responseEnvelopeSchema.parse(response.json())
  assert.equal(response.statusCode, 400)
  assert.equal(error.code, "VALIDATION_FAILED")
  assert.deepEqual(error.details.issues[0].path, ["limit"])
  assert.equal(response.headers["x-request-id"], error.requestId)
})

test("Fastify scopes the REST fallback to the module", async (t) => {
  const app = createHost(t)
  app.get("/health", async () => ({ ok: true }))

  for (const request of [
    { method: "GET", url: "/api/feedbacks/unknown" },
    { method: "GET", url: "/api/feedbacks/getTop" },
  ]) {
    const response = await app.inject(request)
    assert.equal(response.statusCode, 404)
    assert.equal(
      responseEnvelopeSchema.parse(response.json()).error.code,
      "NOT_FOUND"
    )
  }

  const unsupported = await app.inject({
    method: "POST",
    url: "/api/feedbacks",
  })
  assert.equal(unsupported.statusCode, 405)
  assert.equal(unsupported.headers.allow, "GET")
  assert.equal(
    responseEnvelopeSchema.parse(unsupported.json()).error.code,
    "METHOD_NOT_ALLOWED"
  )

  assert.deepEqual((await app.inject("/health")).json(), { ok: true })
})

test("Fastify returns an opaque REST error for invalid handler output", async (t) => {
  const app = createHost(t, () => [{ internalId: "private" }])
  const response = await app.inject("/api/feedbacks")
  assert.equal(response.statusCode, 500)
  assert.deepEqual(responseEnvelopeSchema.parse(response.json()), {
    error: {
      code: "INTERNAL",
      message: "Internal server error",
      requestId: response.headers["x-request-id"],
    },
  })
})
