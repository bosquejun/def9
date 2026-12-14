import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createOpenApiDocument,
  createRestAdapter,
  errorResponse,
  readQueryRequest,
  requestEnvelopeSchema,
  responseEnvelopeSchema,
  successResponse,
} from "@def9/http"
import { defineContract, defineModule, mutation, query } from "def9"
import { createModuleRunner, defineHandlers, page } from "def9/server"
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
    operationDefinition: () => undefined,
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

test("uses contract paths and rejects collisions with generated paths", async () => {
  const operation = {
    auth: "public",
    input: z.object({}),
    output: z.string(),
  }
  const runner = {
    id: "feedback",
    collectionName: "feedbacks",
    operationNames: ["getTop", "getOther"],
    operationMethod: () => "GET",
    operationDefinition: (name) =>
      name === "getTop"
        ? query({ ...operation, path: "/items/top" })
        : query(operation),
    invoke: async (name) => ({ kind: "success", data: name }),
  }
  const response = await createRestAdapter(runner).handle({
    method: "GET",
    url: "/api/v1/feedbacks/items/top",
  })
  assert.deepEqual(await response.json(), { data: "getTop" })
  assert.throws(
    () =>
      createRestAdapter({
        ...runner,
        operationDefinition: (name) =>
          name === "getTop"
            ? query({ ...operation, path: "/get-other" })
            : query(operation),
      }),
    /Duplicate REST route/
  )
})

test("uses the contract's plural identity for the collection and item routes", async () => {
  const feedback = defineModule({
    id: "feedback",
    contract: defineContract({
      identity: {
        singular: "release-note",
        plural: "release-notes",
      },
      operations: {
        getSingle: query({
          path: "/{id}",
          auth: "public",
          input: z.object({ id: z.string() }),
          output: z.string(),
        }),
        getTop: query({
          path: "/",
          auth: "public",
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
      getSingle: ({ input }) => input.id,
    })
  )
  const adapter = createRestAdapter(runner)
  assert.deepEqual(adapter.routes, [
    { method: "GET", path: "/:id" },
    { method: "GET", path: "/" },
  ])
  const response = await adapter.handle({
    method: "GET",
    url: "/api/v1/release-notes",
  })
  assert.deepEqual(await response.json(), { data: "Release" })
  const single = await adapter.handle({
    method: "GET",
    url: "/api/v1/release-notes/Ab%5FC?id=query-value",
  })
  assert.deepEqual(await single.json(), { data: "Ab_C" })
})

test("uses the contract REST base segment ahead of the contract identity", async () => {
  const auth = defineModule({
    id: "auth",
    contract: defineContract({
      identity: { plural: "accounts" },
      api: { baseSegment: "auth" },
      operations: {
        signIn: mutation({
          path: "/sign-in",
          auth: "public",
          input: z.object({}),
          output: z.string(),
        }),
      },
    }),
  })
  const runner = createModuleRunner(
    auth,
    defineHandlers(auth, { signIn: () => "ok" })
  )
  const adapter = createRestAdapter(runner)
  const response = await adapter.handle({
    method: "POST",
    url: "/api/v1/auth/sign-in",
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), { data: "ok" })
})

test("mutations dispatch by method and take input from the Fetch JSON body", async () => {
  const input = z.object({ title: z.string().trim().min(1) })
  const output = z.object({ title: z.string() })
  const operation = { auth: "public", input, output }
  const feedback = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        getTitle: query({ ...operation, path: "/title" }),
        changeTitle: mutation({
          ...operation,
          method: "PATCH",
          path: "/title",
        }),
      },
    }),
  })
  const handlers = defineHandlers(feedback, {
    getTitle: ({ input }) => input,
    changeTitle: ({ input }) => ({ ...input, private: true }),
  })
  const adapter = createRestAdapter(createModuleRunner(feedback, handlers))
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
    pagination: { nextCursor: null, hasMore: false, total: 1 },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(responseEnvelopeSchema.parse(await response.json()), {
    data: [{ title: "Dark mode" }],
    meta: { pagination: { nextCursor: null, hasMore: false, total: 1 } },
  })
  assert.deepEqual(await successResponse(null).json(), { data: null })
  assert.equal(responseEnvelopeSchema.safeParse({}).success, false)
  assert.throws(() => successResponse(undefined))
})

test("adds query pagination input and exposes page metadata through REST and OpenAPI", async () => {
  const listEntries = query({
    path: "/",
    auth: "public",
    input: z.strictObject({ category: z.string() }),
    output: z.array(z.object({ id: z.string() })),
    paginate: true,
  })
  const module = defineModule({
    id: "record",
    contract: defineContract({ operations: { listEntries } }),
  })
  const rows = [{ id: "café" }, { id: "other" }]
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      listEntries: ({ input }) => {
        assert.equal(input.category, "example")
        const { cursor, limit } = input.pagination
        const start = cursor
          ? rows.findIndex(({ id }) => id === cursor[1]) + 1
          : 0
        return page(rows.slice(start, start + limit + 1), limit, ({ id }) => [
          0,
          id,
        ])
      },
    })
  )
  const adapter = createRestAdapter(runner)
  const url = "/api/v1/records?category=example"
  const get = (query = "") =>
    adapter.handle({ method: "GET", url: url + query })
  const firstResponse = await get("&limit=1")
  assert.equal(firstResponse.status, 200)
  const first = await firstResponse.json()
  assert.deepEqual(first.data, [rows[0]])
  assert.equal(first.meta.pagination.hasMore, true)
  assert.equal(typeof first.meta.pagination.nextCursor, "string")
  const lastResponse = await get(
    `&limit=1&cursor=${first.meta.pagination.nextCursor}`
  )
  assert.deepEqual(await lastResponse.json(), {
    data: [rows[1]],
    meta: { pagination: { hasMore: false, nextCursor: null } },
  })
  for (const invalid of ["&limit=101", "&cursor=bad", "&cursor=bnVsbA"]) {
    const response = await get(invalid)
    assert.equal(response.status, 400)
    assert.equal((await response.json()).error.code, "VALIDATION_FAILED")
  }

  const document = createOpenApiDocument([adapter])
  const { parameters } = document.paths["/api/v1/records"].get
  assert.deepEqual(
    parameters.map(({ name, required }) => [name, required]),
    [
      ["category", true],
      ["limit", false],
      ["cursor", false],
    ]
  )
  const response = document.components.schemas["record.listEntries.Response"]
  assert.ok(response.required.includes("meta"))
  assert.ok(response.properties.meta.properties.pagination)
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
