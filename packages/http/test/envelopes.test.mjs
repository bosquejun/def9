import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createRestAdapter,
  errorResponse,
  readQueryRequest,
  requestEnvelopeSchema,
  responseEnvelopeSchema,
  successResponse,
} from "@def9/http"
import { defineContract, defineModule, mutation, query } from "def9"
import { createModuleRunner, defineHandlers } from "def9/server"
import { z } from "zod"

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

test("derives lowercase hyphenated paths and rejects route collisions", () => {
  const runner = {
    id: "account-settings",
    collectionName: "account-settings",
    operationNames: ["getAPIKeys"],
    operationMethod: () => "GET",
    operationCollection: () => undefined,
    operationSingleton: () => false,
  }
  assert.deepEqual(createRestAdapter(runner).routes, [
    { method: "GET", path: "/get-api-keys" },
  ])
  assert.throws(
    () =>
      createRestAdapter({ ...runner, operationNames: ["getTop", "get-top"] }),
    /Duplicate REST route: GET \/api\/v1\/account-settings\/get-top/
  )
  assert.throws(() => createRestAdapter({ ...runner, id: "accountSettings" }))
})

test("overrides operation paths explicitly and validates the route table", async () => {
  const runner = {
    id: "feedback",
    collectionName: "feedbacks",
    operationNames: ["getTop", "getOther"],
    operationMethod: () => "GET",
    operationCollection: () => undefined,
    operationSingleton: () => false,
    invoke: async (name) => ({ kind: "success", data: name }),
  }
  const adapter = createRestAdapter(runner, {
    operationPaths: { getTop: "items/top" },
  })
  const response = await adapter.handle({
    method: "GET",
    url: "/api/v1/feedbacks/items/top",
  })
  assert.deepEqual(await response.json(), { data: "getTop" })
  assert.throws(
    () =>
      createRestAdapter(runner, { operationPaths: { missing: "items/top" } }),
    /Unknown REST operation/
  )
  assert.throws(() =>
    createRestAdapter(runner, { operationPaths: { getTop: "/items/top" } })
  )
  assert.throws(
    () =>
      createRestAdapter(runner, { operationPaths: { getTop: "get-other" } }),
    /Duplicate REST route/
  )
})

test("uses plural and singular identities for the collection and singleton roots", async () => {
  const feedback = defineModule({
    id: "feedback",
    identity: { singular: "release-note", plural: "release-notes" },
    contract: defineContract({
      operations: {
        getSingle: query({
          auth: "public",
          singleton: true,
          input: z.object({}),
          output: z.string(),
        }),
        getTop: query({
          auth: "public",
          collection: true,
          input: z.object({}),
          output: z.string(),
        }),
      },
    }),
  })
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: () => "Release",
      getSingle: () => "Single release",
    })
  )
  const adapter = createRestAdapter(runner)
  assert.deepEqual(adapter.routes, [{ method: "GET", path: "/" }])
  const response = await adapter.handle({
    method: "GET",
    url: "/api/v1/release-notes",
  })
  assert.deepEqual(await response.json(), { data: "Release" })
  const single = await adapter.handle({
    method: "GET",
    url: "/api/v1/release-note",
  })
  assert.deepEqual(await single.json(), { data: "Single release" })
})

test("mutations dispatch by method and take input from the Fetch JSON body", async () => {
  const input = z.object({ title: z.string().trim().min(1) })
  const output = z.object({ title: z.string() })
  const operation = { auth: "public", input, output }
  const feedback = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        getTitle: query(operation),
        changeTitle: mutation({ ...operation, method: "PATCH" }),
      },
    }),
  })
  const handlers = defineHandlers(feedback, {
    getTitle: ({ input }) => input,
    changeTitle: ({ input }) => ({ ...input, private: true }),
  })
  const adapter = createRestAdapter(createModuleRunner(feedback, handlers), {
    operationPaths: { getTitle: "title", changeTitle: "title" },
  })
  const url = "http://localhost/api/v1/feedbacks/title?title=query"
  const patched = await adapter.handle(
    new Request(url, {
      method: "PATCH",
      body: JSON.stringify({ title: "  body " }),
      headers: { "content-type": "application/json" },
    })
  )
  assert.deepEqual(await patched.json(), { data: { title: "body" } })
  const queryResponse = await adapter.handle(new Request(url))
  assert.deepEqual(await queryResponse.json(), { data: { title: "query" } })
  const unsupported = await adapter.handle(new Request(url, { method: "POST" }))
  assert.equal(unsupported.status, 405)
  assert.equal(unsupported.headers.get("allow"), "GET, PATCH")
  const malformed = await adapter.handle(
    new Request(url, { method: "PATCH", body: "{" })
  )
  assert.equal(malformed.status, 400)
  assert.equal((await malformed.json()).error.code, "INVALID_JSON")
})

test("serializes success with optional pagination metadata", async () => {
  const response = successResponse([{ title: "Dark mode" }], {
    nextCursor: null,
    hasMore: false,
    total: 1,
  })
  assert.equal(response.status, 200)
  assert.deepEqual(responseEnvelopeSchema.parse(await response.json()), {
    data: [{ title: "Dark mode" }],
    meta: { nextCursor: null, hasMore: false, total: 1 },
  })
  assert.deepEqual(await successResponse(null).json(), { data: null })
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
    error: {
      code: "VALIDATION_FAILED",
      message: "Invalid input",
      details,
      requestId: response.headers.get("x-request-id"),
    },
  })
  assert.match(envelope.error.requestId, /^req_[A-Za-z0-9_-]{21}$/)
  assert.throws(() => errorResponse(200, "VALIDATION_FAILED", "Invalid input"))
  assert.equal(
    responseEnvelopeSchema.safeParse({ data: null, error: envelope.error })
      .success,
    false
  )
})
