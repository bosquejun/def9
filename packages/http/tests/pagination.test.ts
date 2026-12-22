import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers, page } from "@def9/core/server"
import {
  createOpenApiDocument,
  createRestAdapter,
  errorEnvelopeSchema,
} from "@def9/http"
import { z } from "zod"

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
    error: null,
    meta: { pagination: { hasMore: false, nextCursor: null } },
  })
  for (const invalid of ["&limit=101", "&cursor=bad", "&cursor=bnVsbA"]) {
    const response = await get(invalid)
    assert.equal(response.status, 400)
    const failure = errorEnvelopeSchema.parse(await response.json())
    assert.equal(failure.data, null)
    assert.equal(failure.meta, null)
    assert.equal(failure.error.code, "VALIDATION_FAILED")
    assert.ok(
      z
        .object({ issues: z.array(z.unknown()).min(1) })
        .safeParse(failure.error.details).success
    )
  }

  const document = JSON.parse(JSON.stringify(createOpenApiDocument([adapter])))
  const { parameters } = document.paths["/api/v1/records"].get
  assert.deepEqual(
    parameters.map(
      ({ name, required }: { name: string; required: boolean }) => [
        name,
        required,
      ]
    ),
    [
      ["category", true],
      ["limit", false],
      ["cursor", false],
    ]
  )
  const response = document.components.schemas["record.listEntries.Response"]
  assert.deepEqual(response.required, ["data", "error", "meta"])
  assert.equal(response.properties.error.type, "null")
  assert.ok(response.properties.meta.properties.pagination)
})
