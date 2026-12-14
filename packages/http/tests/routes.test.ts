import assert from "node:assert/strict"
import { test } from "node:test"

import { createRestAdapter } from "@def9/http"
import { defineContract, defineModule, mutation, query } from "def9"
import { createModuleRunner, defineHandlers } from "def9/server"
import { z } from "zod"

test("derives lowercase hyphenated paths and rejects route collisions", () => {
  const runner = {
    id: "account-settings",
    collectionName: "account-settings",
    operationNames: ["getAPIKeys"],
    operationMethod: () => "GET",
    operationDefinition: () => undefined,
  }
  // @ts-expect-error Exercise routing with a partial runner.
  assert.deepEqual(createRestAdapter(runner).routes, [
    { method: "GET", path: "/get-api-keys" },
  ])
  assert.throws(
    () =>
      // @ts-expect-error Route validation uses a partial runner.
      createRestAdapter({ ...runner, operationNames: ["getTop", "get-top"] }),
    /Duplicate REST route: GET \/api\/v1\/account-settings\/get-top/
  )
  // @ts-expect-error Route validation uses a partial runner.
  assert.throws(() => createRestAdapter({ ...runner, id: "accountSettings" }))
})

test("uses contract paths and rejects collisions with generated paths", async () => {
  const operation = {
    auth: "public" as const,
    input: z.object({}),
    output: z.object({ value: z.string() }),
  }
  const runner = {
    id: "feedback",
    collectionName: "feedbacks",
    operationNames: ["getTop", "getOther"],
    operationMethod: () => "GET",
    operationDefinition: (name: string) =>
      name === "getTop"
        ? query({ ...operation, path: "/items/top" })
        : query(operation),
    invoke: async (name: string) => ({
      kind: "success",
      data: { value: name },
    }),
  }
  // @ts-expect-error Exercise dispatch with the runner methods used by this route.
  const response = await createRestAdapter(runner).handle({
    method: "GET",
    url: "/api/v1/feedbacks/items/top",
  })
  assert.deepEqual(await response.json(), {
    data: { value: "getTop" },
    error: null,
    meta: null,
  })
  assert.throws(
    () =>
      // @ts-expect-error Route validation uses a partial runner.
      createRestAdapter({
        ...runner,
        operationDefinition: (name: string) =>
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
          output: z.object({ value: z.string() }),
        }),
        getTop: query({
          path: "/",
          auth: "public",
          input: z.object({}),
          output: z.object({ value: z.string() }),
        }),
      },
    }),
  })
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      getTop: () => ({ value: "Release" }),
      getSingle: ({ input }) => ({ value: input.id }),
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
  assert.deepEqual(await response.json(), {
    data: { value: "Release" },
    error: null,
    meta: null,
  })
  const single = await adapter.handle({
    method: "GET",
    url: "/api/v1/release-notes/Ab%5FC?id=query-value",
  })
  assert.deepEqual(await single.json(), {
    data: { value: "Ab_C" },
    error: null,
    meta: null,
  })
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
          output: z.object({ value: z.string() }),
        }),
      },
    }),
  })
  const runner = createModuleRunner(
    auth,
    defineHandlers(auth, { signIn: () => ({ value: "ok" }) })
  )
  const adapter = createRestAdapter(runner)
  const response = await adapter.handle({
    method: "POST",
    url: "/api/v1/auth/sign-in",
  })
  assert.equal(response.status, 200)
  assert.deepEqual(await response.json(), {
    data: { value: "ok" },
    error: null,
    meta: null,
  })
})

test("mutations dispatch by method and take input from the Fetch JSON body", async () => {
  const input = z.object({ title: z.string().trim().min(1) })
  const output = z.object({ title: z.string() })
  const operation = { auth: "public", input, output } as const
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
  assert.deepEqual(await patched.json(), {
    data: { title: "body" },
    error: null,
    meta: null,
  })
  const queryResponse = await adapter.handle(new Request(url))
  assert.deepEqual(await queryResponse.json(), {
    data: { title: "query" },
    error: null,
    meta: null,
  })
  const unsupported = await adapter.handle(new Request(url, { method: "POST" }))
  assert.equal(unsupported.status, 405)
  assert.equal(unsupported.headers.get("allow"), "GET, PATCH")
  const malformed = await adapter.handle(
    new Request(url, { method: "PATCH", body: "{" })
  )
  assert.equal(malformed.status, 400)
  assert.equal((await malformed.json()).error.code, "INVALID_JSON")
})
