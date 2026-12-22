import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineContract,
  defineModule,
  error,
  mutation,
  query,
} from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { z } from "zod"

import { feedback, records } from "./support/feedback.ts"
import { startShelf } from "./support/shelf.ts"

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
      naming: { plural: "surveys" },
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
          output: z.object({ status: z.string() }),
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
        current: () => ({ status: "open" }),
        vote: () => ({ title: "Dark mode", related: [] }),
      })
    ),
  ])
  const address = await host.start()
  const docs = await fetch(`${address}/docs/api`)
  assert.equal(docs.status, 200)
  assert.match(docs.headers.get("content-type") ?? "", /^text\/html/)
  const html = await docs.text()
  assert.match(html, /<title>Feedback API<\/title>/)
  assert.match(html, /"showDeveloperTools":\s*"never"/)
  assert.match(html, /"agent":\s*\{\s*"disabled":\s*true/)
  assert.match(html, /js\/scalar\.js/)
  const script = await fetch(`${address}/docs/api/js/scalar.js`)
  assert.equal(script.status, 200)
  assert.match(
    script.headers.get("content-type") ?? "",
    /^application\/javascript/
  )
  assert.ok(script.body)
  await script.body.cancel()

  const response = await fetch(`${address}/docs/api/openapi.json`)
  assert.equal(response.status, 200)
  const document = JSON.parse(await response.text())
  assert.equal(document.openapi, "3.2.0")
  assert.deepEqual(document.info, { title: "Feedback API", version: "2.0" })
  assert.deepEqual(document.tags, [
    { name: "Feedback" },
    { name: "Customer Survey" },
    { name: "Health" },
  ])
  assert.deepEqual(Object.keys(document.paths).sort(), [
    "/api/health",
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
  assert.equal(vote["x-badges"][0].name, "Public")
  assert.equal(vote.requestBody.required, true)
  function resolve({ $ref }: { $ref: string }) {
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
  const responseSchema = (
    operation: {
      responses: Record<
        number,
        {
          content: {
            "application/json": {
              schema: { $ref: string; anyOf: { $ref: string }[] }
            }
          }
        }
      >
    },
    status: number
  ) => operation.responses[status].content["application/json"].schema
  const errorCode = (schema: { $ref: string }) =>
    resolve(schema).properties.error.properties.code.const
  assert.equal(errorCode(responseSchema(getTop, 400)), "VALIDATION_FAILED")
  const invalid = resolve(responseSchema(getTop, 400))
  assert.deepEqual(invalid.required, ["data", "error", "meta"])
  assert.ok(
    invalid.properties.error.properties.details.anyOf.some(
      (schema: { properties?: { issues?: unknown } }) =>
        schema.properties?.issues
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
  assert.match(await yaml.text(), /openapi: 3\.2\.0/)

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
    assert.ok(response.body)
    await response.body.cancel()
  }
})

test("OpenAPI names resource operations and says who can call them", async (t) => {
  const app = await startShelf()
  t.after(() => app.close())
  const { paths } = createOpenApiDocument(
    app.modules.map((runner) => createRestAdapter(runner))
  )
  const operations = Object.values(paths)
    .flatMap((path) => Object.values(path))
    .map((operation) => [
      Reflect.get(operation, "summary"),
      Reflect.get(operation, "x-badges")[0].name,
    ])
  const signedIn = "Signed in"
  assert.deepEqual(
    operations.sort(([a], [b]) => a.localeCompare(b)),
    [
      ["Create Item", signedIn],
      ["Create Tag", "shelf:tags.create"],
      ["Get Item", signedIn],
      ["Get Many Items", signedIn],
      ["List Items", signedIn],
      ["List Tags", "shelf:tags.list"],
      ["Remove Item", signedIn],
      ["Update Item", signedIn],
    ]
  )
})
