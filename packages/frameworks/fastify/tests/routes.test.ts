import assert from "node:assert/strict"
import { test } from "node:test"

import {
  combineContracts,
  defineContract,
  defineModule,
  mutation,
  query,
} from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { fastify, mountFastify } from "@def9/fastify"
import { createRestAdapter, responseEnvelopeSchema } from "@def9/http"
import Fastify from "fastify"
import { z } from "zod"

import { createHost } from "./support/feedback.ts"

test("Fastify serves a contract-derived route with the REST success envelope", async (t) => {
  const app = createHost(t)
  const response = await app.inject("/api/v1/feedbacks?limit=1")
  assert.equal(response.statusCode, 200)
  assert.match(String(response.headers["content-type"]), /^application\/json/)
  assert.deepEqual(responseEnvelopeSchema.parse(response.json()), {
    data: [{ title: "Dark mode" }],
    error: null,
    meta: null,
  })
})

test("Fastify mounts collection, item, and custom nested routes together", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  const operation = {
    auth: "public" as const,
    input: z.object({}),
    output: z.object({ value: z.string() }),
  }
  const module = defineModule({
    id: "feedback",
    contract: defineContract({
      naming: { singular: "response", plural: "responses" },
      operations: {
        listResponses: query({ ...operation, path: "/" }),
        getResponse: query({
          path: "/{id}",
          ...operation,
          input: z.object({ id: z.string() }),
        }),
        recent: query({ ...operation, path: "/moderation/recent" }),
      },
    }),
  })
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      listResponses: () => ({ value: "collection" }),
      getResponse: ({ input }) => ({ value: input.id }),
      recent: () => ({ value: "recent" }),
    })
  )
  mountFastify(app, createRestAdapter(runner))
  for (const [url, data] of [
    ["/api/v1/responses", "collection"],
    ["/api/v1/responses/Ab_C", "Ab_C"],
    ["/api/v1/responses/moderation/recent", "recent"],
  ]) {
    const response = await app.inject(url)
    assert.equal(response.statusCode, 200)
    assert.deepEqual(response.json(), {
      data: { value: data },
      error: null,
      meta: null,
    })
  }
})

test("CRUD writes use the collection and item paths", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  const item = z.object({ id: z.string(), title: z.string() })
  const module = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        createFeedback: mutation({
          path: "/",
          auth: "public",
          input: item.pick({ title: true }),
          output: item,
        }),
        updateFeedback: mutation({
          path: "/{id}",
          auth: "public",
          method: "PATCH",
          input: item,
          output: item,
          errors: ["NOT_FOUND"],
        }),
        deleteFeedback: mutation({
          path: "/{id}",
          auth: "public",
          method: "DELETE",
          input: item.pick({ id: true }),
          output: item.pick({ id: true }),
          errors: ["NOT_FOUND"],
        }),
      },
    }),
  })
  let record: { id: string; title: string } | undefined
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      createFeedback: ({ input }) => (record = { ...input, id: "Ab_C" }),
      updateFeedback: ({ error, input }) => {
        if (record?.id !== input.id) throw error("NOT_FOUND")
        return (record = input)
      },
      deleteFeedback: ({ error, input }) => {
        if (record?.id !== input.id) throw error("NOT_FOUND")
        record = undefined
        return input
      },
    })
  )
  mountFastify(app, createRestAdapter(runner))
  const created = await app.inject({
    method: "POST",
    url: "/api/v1/feedbacks",
    payload: { title: "Dark mode" },
  })
  assert.equal(created.statusCode, 201)
  assert.deepEqual(created.json(), {
    data: { id: "Ab_C", title: "Dark mode" },
    error: null,
    meta: null,
  })
  const url = created.headers.location
  assert.equal(url, "/api/v1/feedbacks/Ab_C")
  const update = await app.inject({
    method: "PATCH",
    url,
    payload: { id: "ignored", title: "Dark theme" },
  })
  assert.equal(update.statusCode, 200)
  assert.deepEqual(update.json(), {
    data: { id: "Ab_C", title: "Dark theme" },
    error: null,
    meta: null,
  })
  const unsupported = await app.inject(url)
  assert.equal(unsupported.statusCode, 405)
  assert.equal(unsupported.headers.allow, "DELETE, PATCH")
  const deleted = await app.inject({ method: "DELETE", url })
  assert.equal(deleted.statusCode, 200)
  assert.deepEqual(deleted.json(), {
    data: { id: "Ab_C" },
    error: null,
    meta: null,
  })
  const missing = await app.inject({ method: "DELETE", url })
  assert.equal(missing.statusCode, 404)
  assert.equal(missing.json().error.code, "NOT_FOUND")
})

test("Fastify serves a mutation and returns Def9 errors for invalid bodies", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  const feedback = defineModule({
    id: "feedback",
    contract: defineContract({
      operations: {
        submitVote: mutation({
          auth: "public",
          input: z.object({ votes: z.int().positive() }),
          output: z.object({ votes: z.int() }),
        }),
      },
    }),
  })
  let total = 0
  const runner = createModuleRunner(
    feedback,
    defineHandlers(feedback, {
      submitVote: ({ input }) => ({ votes: (total += input.votes) }),
    })
  )
  mountFastify(app, createRestAdapter(runner))
  const url = "/api/v1/feedbacks/submit-vote"
  const submitted = await app.inject({
    url,
    method: "POST",
    payload: { votes: 2 },
  })
  assert.equal(submitted.statusCode, 200)
  assert.deepEqual(submitted.json(), {
    data: { votes: 2 },
    error: null,
    meta: null,
  })

  for (const { status, code, payload, headers } of [
    { status: 400, code: "VALIDATION_FAILED", payload: { votes: 0 } },
    {
      status: 400,
      code: "INVALID_JSON",
      payload: "{",
      headers: { "content-type": "application/json" },
    },
    {
      status: 415,
      code: "UNSUPPORTED_MEDIA_TYPE",
      payload: '{"votes":1}',
      headers: { "content-type": "text/plain" },
    },
  ]) {
    const response = await app.inject({ url, method: "POST", payload, headers })
    assert.equal(response.statusCode, status)
    assert.equal(response.json().error.code, code)
    assert.equal(
      response.headers["x-request-id"],
      response.json().error.requestId
    )
  }
  assert.equal(total, 2)
})

test("Fastify mounts a feature's own base and rejects two modules on one base", async () => {
  const ping = query({
    auth: "public",
    input: z.object({}),
    output: z.object({ ok: z.boolean() }),
  })
  const directory = defineModule({
    id: "directory",
    contract: combineContracts({
      contracts: {
        people: defineContract({
          api: { baseSegment: "people" },
          operations: { ping },
        }),
      },
    }),
  })
  const people = defineModule({
    id: "people",
    contract: defineContract({
      api: { baseSegment: "people" },
      operations: { ping },
    }),
  })
  const runners = [
    createModuleRunner(
      directory,
      defineHandlers(directory, { ping: () => ({ ok: true }) })
    ),
    createModuleRunner(
      people,
      defineHandlers(people, { ping: () => ({ ok: true }) })
    ),
  ]
  const host = fastify({ port: 0 }).create()
  try {
    await host.mount([runners[0]])
    const address = await host.start()
    const response = await fetch(`${address}/api/v1/people/ping`)
    assert.equal(response.status, 200)
  } finally {
    await host.close()
  }
  const clash = fastify({ port: 0 }).create()
  try {
    await assert.rejects(
      async () => clash.mount(runners),
      /Modules directory and people both serve \/api\/v1\/people/
    )
  } finally {
    await clash.close()
  }
})
