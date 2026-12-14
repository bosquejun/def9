import assert from "node:assert/strict"
import { test } from "node:test"

import { fastify, mountFastify } from "@def9/fastify"
import {
  createOpenApiDocument,
  createRestAdapter,
  responseEnvelopeSchema,
} from "@def9/http"
import {
  defineConfig,
  defineContract,
  defineModule,
  definePermissions,
  error,
  mutation,
  query,
} from "def9"
import { createApp, createModuleRunner, defineHandlers } from "def9/server"
import Fastify from "fastify"
import { z } from "zod"

const feedback = defineModule({
  id: "feedback",
  contract: defineContract({
    operations: {
      getTop: query({
        path: "/",
        auth: "public",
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
  const response = await app.inject("/api/v1/feedbacks?limit=1")
  assert.equal(response.statusCode, 200)
  assert.match(response.headers["content-type"], /^application\/json/)
  assert.deepEqual(responseEnvelopeSchema.parse(response.json()), {
    data: [{ title: "Dark mode" }],
    error: null,
    meta: null,
  })
})

test("HTTP and in-process calls enforce the same module permission", async (t) => {
  const module = defineModule({
    id: "report",
    contract: defineContract({
      permissions: definePermissions({
        entries: { read: { description: "Read report entries" } },
      }),
      operations: {
        readEntry: query({
          path: "/",
          auth: { permission: "entries.read" },
          input: z.object({ title: z.string().trim().min(1) }),
          output: z.object({ title: z.string(), userId: z.string() }),
        }),
      },
    }),
  })
  const owner = { id: "owner" }
  const guest = { id: "guest" }
  const config = defineConfig({
    modules: [module],
    auth: {
      resolve({ authorization, cookie }) {
        if (authorization === "Bearer owner") return owner
        if (cookie === "session=guest") return guest
        return null
      },
      async hasPermission(user, name) {
        assert.equal(name, "report:entries.read")
        return user.id === owner.id
      },
    },
  })
  let calls = 0
  const app = createApp(
    config,
    defineHandlers(module, {
      readEntry: ({ input, user }) => {
        calls++
        return { ...input, userId: user.id, internal: true }
      },
    })
  )
  const host = Fastify()
  t.after(async () => {
    await host.close()
    await app.close()
  })
  await app.start()
  const [runner] = app.modules
  const adapter = createRestAdapter(runner)
  mountFastify(host, adapter)
  const document = createOpenApiDocument([adapter])
  const { responses } = document.paths["/api/v1/reports"].get
  for (const [status, code] of [
    [401, "UNAUTHENTICATED"],
    [403, "FORBIDDEN"],
  ]) {
    const schema = responses[status].content["application/json"].schema
    assert.equal(schema.$ref, `#/components/schemas/ErrorEnvelope.${code}`)
    assert.equal(
      document.components.schemas[`ErrorEnvelope.${code}`].properties.error
        .properties.code.const,
      code
    )
  }
  const url = "/api/v1/reports?title=%20summary%20&user=owner"
  const request = (headers, path = url) => host.inject({ url: path, headers })
  assert.equal(
    (await request({ authorization: "Bearer owner" }, "/api/v1/reports"))
      .statusCode,
    400
  )
  const anonymous = await request({})
  assert.equal(anonymous.statusCode, 401)
  assert.equal(anonymous.json().error.code, "UNAUTHENTICATED")
  const denied = await request({ cookie: "session=guest" })
  assert.equal(denied.statusCode, 403)
  assert.equal(denied.json().error.code, "FORBIDDEN")
  assert.equal(
    (await runner.invoke("readEntry", { title: "summary" })).kind,
    "unauthenticated"
  )
  assert.equal(
    (await runner.invoke("readEntry", { title: "summary" }, { user: guest }))
      .kind,
    "forbidden"
  )
  assert.equal(
    (await runner.invoke("readEntry", {}, { user: owner })).kind,
    "invalid_input"
  )
  assert.equal(calls, 0)
  const allowed = await request({ authorization: "Bearer owner" })
  const internal = await runner.invoke(
    "readEntry",
    { title: " summary " },
    { user: owner }
  )
  assert.equal(allowed.statusCode, 200)
  assert.deepEqual(allowed.json(), {
    data: { title: "summary", userId: "owner" },
    error: null,
    meta: null,
  })
  assert.deepEqual(internal, { kind: "success", data: allowed.json().data })
  assert.equal(calls, 2)
})

test("Fastify mounts collection, item, and custom nested routes together", async (t) => {
  const app = Fastify()
  t.after(() => app.close())
  const operation = { auth: "public", input: z.object({}), output: z.string() }
  const module = defineModule({
    id: "feedback",
    contract: defineContract({
      identity: { singular: "response", plural: "responses" },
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
      listResponses: () => "collection",
      getResponse: ({ input }) => input.id,
      recent: () => "recent",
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
    assert.deepEqual(response.json(), { data, error: null, meta: null })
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
  let record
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

test("Fastify forwards REST validation errors and request IDs", async (t) => {
  const app = createHost(t)
  const response = await app.inject("/api/v1/feedbacks?limit=3")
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
    { method: "GET", url: "/api/v1/feedbacks/unknown" },
    { method: "GET", url: "/api/v1/feedbacks/getTop" },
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
    url: "/api/v1/feedbacks",
  })
  assert.equal(unsupported.statusCode, 405)
  assert.equal(unsupported.headers.allow, "GET")
  assert.equal(
    responseEnvelopeSchema.parse(unsupported.json()).error.code,
    "METHOD_NOT_ALLOWED"
  )

  assert.deepEqual((await app.inject("/health")).json(), { ok: true })
  assert.equal((await app.inject("/api/feedbacks")).statusCode, 404)
})

test("Fastify returns an opaque REST error for invalid handler output", async (t) => {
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

test("Fastify serves Scalar and OpenAPI for the actual mounted routes", async (t) => {
  const item = z.object({
    title: z.string(),
    get related() {
      return item.array()
    },
  })
  const survey = defineModule({
    id: "customer-survey",
    contract: defineContract({
      identity: { plural: "surveys" },
      api: { baseSegment: "ballot" },
      errors: {
        BALLOT_NOT_FOUND: error({
          kind: "not_found",
          message: "Ballot not found",
        }),
      },
      operations: {
        current: query({
          path: "/{id}",
          auth: "public",
          label: "Read Current Ballot",
          errors: ["BALLOT_NOT_FOUND"],
          input: z.object({ id: z.string() }),
          output: z.string(),
        }),
        vote: mutation({
          path: "/actions/vote",
          auth: "public",
          method: "PATCH",
          label: "Cast Vote",
          description: "Submit a vote.",
          input: z.object({ votes: z.int().positive() }),
          output: item,
        }),
      },
    }),
  })
  const host = fastify({
    port: 0,
    scalar: { routePrefix: "/docs/api", title: "Feedback API", version: "2.0" },
  }).create()
  t.after(() => host.close())
  await host.mount([
    createModuleRunner(
      feedback,
      defineHandlers(feedback, { getTop: () => records })
    ),
    createModuleRunner(
      survey,
      defineHandlers(survey, {
        current: () => "open",
        vote: () => ({ title: "Dark mode", related: [] }),
      })
    ),
  ])
  const address = await host.start()
  const docs = await fetch(`${address}/docs/api`)
  assert.equal(docs.status, 200)
  assert.match(docs.headers.get("content-type"), /^text\/html/)
  const html = await docs.text()
  assert.match(html, /<title>Feedback API<\/title>/)
  assert.match(html, /js\/scalar\.js/)
  const script = await fetch(`${address}/docs/api/js/scalar.js`)
  assert.equal(script.status, 200)
  assert.match(script.headers.get("content-type"), /^application\/javascript/)
  await script.body.cancel()

  const response = await fetch(`${address}/docs/api/openapi.json`)
  assert.equal(response.status, 200)
  const document = await response.json()
  assert.equal(document.openapi, "3.1.0")
  assert.deepEqual(document.info, { title: "Feedback API", version: "2.0" })
  assert.deepEqual(document.tags, [
    { name: "Feedback" },
    { name: "Customer Survey" },
  ])
  assert.deepEqual(Object.keys(document.paths).sort(), [
    "/api/v1/ballot/actions/vote",
    "/api/v1/ballot/{id}",
    "/api/v1/feedbacks",
  ])
  const getTop = document.paths["/api/v1/feedbacks"].get
  assert.equal(getTop.summary, "Get Top")
  assert.deepEqual(getTop.tags, ["Feedback"])
  const [limit] = getTop.parameters
  assert.equal(limit.name, "limit")
  assert.equal(limit.in, "query")
  assert.equal(limit.required, false)
  assert.equal(limit.schema.default, 2)
  assert.equal(
    document.paths["/api/v1/ballot/{id}"].get.summary,
    "Read Current Ballot"
  )
  assert.deepEqual(document.paths["/api/v1/ballot/{id}"].get.parameters, [
    { name: "id", in: "path", required: true, schema: { type: "string" } },
  ])
  const vote = document.paths["/api/v1/ballot/actions/vote"].patch
  assert.equal(vote.operationId, "customer-survey.vote")
  assert.equal(vote.summary, "Cast Vote")
  assert.deepEqual(vote.tags, ["Customer Survey"])
  assert.equal(vote.description, "Submit a vote.")
  assert.equal(vote.requestBody.required, true)
  function resolve({ $ref }) {
    return $ref
      .slice(2)
      .split("/")
      .reduce((value, key) => value[key], document)
  }
  const input = resolve(vote.requestBody.content["application/json"].schema)
  assert.deepEqual(input.required, ["votes"])
  const output = resolve(vote.responses[200].content["application/json"].schema)
  assert.deepEqual(output.required, ["data", "error", "meta"])
  assert.equal(output.properties.error.type, "null")
  assert.equal(output.properties.meta.type, "null")
  const data = resolve(output.properties.data)
  assert.deepEqual(resolve(data.properties.related.items), data)
  const responseSchema = (operation, status) =>
    operation.responses[status].content["application/json"].schema
  const errorCode = (schema) =>
    resolve(schema).properties.error.properties.code.const
  assert.equal(errorCode(responseSchema(getTop, 400)), "VALIDATION_FAILED")
  const invalid = resolve(responseSchema(getTop, 400))
  assert.deepEqual(invalid.required, ["data", "error", "meta"])
  assert.ok(
    invalid.properties.error.properties.details.anyOf.some(
      (schema) => schema.properties?.issues
    )
  )
  assert.equal(errorCode(responseSchema(getTop, 500)), "INTERNAL")
  assert.equal(getTop.responses[401], undefined)
  assert.equal(getTop.responses[403], undefined)
  assert.deepEqual(responseSchema(vote, 400).anyOf.map(errorCode), [
    "VALIDATION_FAILED",
    "INVALID_JSON",
  ])
  assert.equal(errorCode(responseSchema(vote, 415)), "UNSUPPORTED_MEDIA_TYPE")
  const ballot = document.paths["/api/v1/ballot/{id}"].get
  assert.match(ballot.responses[404].description, /BALLOT_NOT_FOUND/)
  assert.equal(errorCode(responseSchema(ballot, 404)), "BALLOT_NOT_FOUND")

  const yaml = await fetch(`${address}/docs/api/openapi.yaml`)
  assert.equal(yaml.status, 200)
  assert.match(await yaml.text(), /openapi: 3\.1\.0/)

  const submitted = await fetch(`${address}/api/v1/ballot/actions/vote`, {
    method: "PATCH",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ votes: 1 }),
  })
  assert.equal(submitted.status, 200)
  assert.deepEqual(await submitted.json(), {
    data: { title: "Dark mode", related: [] },
    error: null,
    meta: null,
  })
})

test("Fastify enables the default reference explicitly and validates Scalar options", async (t) => {
  assert.throws(
    () => fastify({ scalar: { routePrefix: "/:dynamic" } }),
    z.ZodError
  )
  for (const scalar of [undefined, true]) {
    const host = fastify({ port: 0, scalar }).create()
    t.after(() => host.close())
    await host.mount([])
    const address = await host.start()
    const response = await fetch(`${address}/api/docs/openapi.json`)
    assert.equal(response.status, scalar ? 200 : 404)
    await response.body.cancel()
  }
})
