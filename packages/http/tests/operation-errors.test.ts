import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, error, query } from "@def9/core"
import {
  AppError,
  createModuleRunner,
  defineHandlers,
  defineService,
} from "@def9/core/server"
import {
  createOpenApiDocument,
  createRestAdapter,
  errorEnvelopeSchema,
} from "@def9/http"
import { z } from "zod"

test("declared operation errors drive the runner, REST responses, and OpenAPI", async () => {
  const definition = {
    auth: "public" as const,
    input: z.object({ id: z.string() }),
    output: z.object({ record: z.string().nullable() }),
  }
  const module = defineModule({
    id: "record",
    contract: defineContract({
      errors: {
        RECORD_LOCKED: error({
          kind: "conflict",
          message: "The record is locked",
          details: z.object({ id: z.string() }),
        }),
        ALREADY_EDITED: error({
          kind: "conflict",
          message: "The record was already edited",
        }),
      },
      operations: {
        get: query({ ...definition, path: "/{id}" }),
        compare: query({
          ...definition,
          path: "/compare",
          errors: ["NOT_FOUND", "RECORD_LOCKED", "ALREADY_EDITED"],
        }),
      },
    }),
  })
  const recordService = defineService(module, {
    setup: ({ appError }) => ({
      reportLocked(id: string) {
        throw appError("RECORD_LOCKED", `Record ${id} is locked`, { id })
      },
    }),
  })
  const runner = createModuleRunner(
    module,
    defineHandlers(module, {
      get: () => ({ record: null }),
      compare: ({ error, input, use }) => {
        if (input.id === "service")
          return use(recordService).reportLocked(input.id)
        if (input.id === "gone") throw error("NOT_FOUND")
        // @ts-expect-error Missing required details must cause an internal error.
        if (input.id === "invalidDetails") throw error("RECORD_LOCKED", {})
        // @ts-expect-error An undeclared code must cause an internal error.
        if (input.id === "undeclared") throw error("INTERNAL")
        throw new AppError("RECORD_LOCKED", "Internal lock message", {
          id: input.id,
          private: "never include this",
        })
      },
    })
  )
  const adapter = createRestAdapter(runner, { onError: () => {} })
  const handle = (path: string) =>
    adapter.handle({ method: "GET", url: "/api/v1/records" + path })

  const omitted = await handle("/absent")
  assert.equal(omitted.status, 200)
  assert.deepEqual(await omitted.json(), {
    data: { record: null },
    error: null,
    meta: null,
  })

  const missing = await handle("/compare?id=gone")
  assert.equal(missing.status, 404)
  const failure = errorEnvelopeSchema.parse(await missing.json())
  assert.equal(failure.data, null)
  assert.equal(failure.meta, null)
  assert.equal(failure.error.code, "NOT_FOUND")
  assert.equal(failure.error.details, null)

  const expected = {
    code: "RECORD_LOCKED",
    message: "The record is locked",
    details: { id: "b" },
  }
  const conflict = await handle("/compare?id=b")
  assert.equal(conflict.status, 409)
  const {
    data,
    error: { requestId, ...body },
    meta,
  } = errorEnvelopeSchema.parse(await conflict.json())
  assert.equal(data, null)
  assert.equal(meta, null)
  assert.deepEqual(body, expected)
  assert.equal(conflict.headers.get("x-request-id"), requestId)
  assert.deepEqual(await runner.invoke("compare", { id: "b" }), {
    kind: "operation_error",
    errorKind: "conflict",
    ...expected,
  })
  const serviceResponse = await handle("/compare?id=service")
  assert.equal(serviceResponse.status, 409)
  const serviceError = errorEnvelopeSchema.parse(
    await serviceResponse.json()
  ).error
  assert.equal(serviceError.code, "RECORD_LOCKED")
  assert.equal(serviceError.message, "Record service is locked")
  assert.deepEqual(serviceError.details, { id: "service" })
  for (const id of ["invalidDetails", "undeclared"]) {
    const response = await handle("/compare?id=" + id)
    assert.equal(response.status, 500)
    assert.equal(
      errorEnvelopeSchema.parse(await response.json()).error.code,
      "INTERNAL"
    )
  }

  const document = JSON.parse(JSON.stringify(createOpenApiDocument([adapter])))
  const { paths, components } = document
  const record = paths["/api/v1/records/{id}"].get
  assert.equal(record.responses[404], undefined)
  assert.deepEqual(
    components.schemas["record.get.Response"].properties.data.properties.record
      .type,
    ["string", "null"]
  )
  const compare = paths["/api/v1/records/compare"].get
  const schema = (status: number) =>
    compare.responses[status].content["application/json"].schema
  assert.equal(
    schema(404).$ref,
    "#/components/schemas/record.compare.Error.NOT_FOUND"
  )
  assert.equal(schema(409).anyOf.length, 2)
  const locked =
    components.schemas["record.compare.Error.RECORD_LOCKED"].properties.error
  assert.equal(locked.properties.code.const, "RECORD_LOCKED")
  assert.ok(locked.required.includes("details"))
  assert.ok(
    locked.properties.details.anyOf.some(
      (shape: { properties?: { id?: { type: string } } }) =>
        shape.properties?.id?.type === "string"
    )
  )
  const missingSchema = components.schemas["record.compare.Error.NOT_FOUND"]
  assert.deepEqual(missingSchema.required, ["data", "error", "meta"])
  assert.equal(missingSchema.properties.data.type, "null")
  assert.equal(missingSchema.properties.meta.type, "null")
  assert.equal(missingSchema.properties.error.properties.details.type, "null")
})
