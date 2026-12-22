import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { createOpenApiDocument, createRestAdapter } from "@def9/http"
import { writeQuery } from "@def9/http/routes"
import { z } from "zod"

/** Serves a query that returns the input its handler received. */
function serve(input: z.ZodType) {
  const module = defineModule({
    id: "probe",
    contract: defineContract({
      operations: {
        echo: query({
          auth: "public",
          input,
          output: z.object({ input: z.unknown() }),
        }),
      },
    }),
  })
  const adapter = createRestAdapter(
    createModuleRunner(
      module,
      defineHandlers(module, { echo: ({ input }) => ({ input }) })
    )
  )
  return {
    adapter,
    async read(search: string) {
      const response = await adapter.handle({
        method: "GET",
        url: `/api/v1/probes/echo?${search}`,
      })
      const { data, error } = await response.json()
      return error ? error.code : data.input
    },
  }
}

test("text becomes the number, boolean or list the schema asks for", async () => {
  const { read } = serve(
    z.object({
      text: z.string().optional(),
      count: z.number().optional(),
      exact: z.boolean().optional(),
      tags: z.array(z.string()).optional(),
      sizes: z.array(z.int()).optional(),
      level: z.union([z.literal("all"), z.int()]).optional(),
      size: z.literal([1, 2]).optional(),
      maybe: z.number().nullish(),
    })
  )
  const cases: [search: string, expected: unknown][] = [
    ["text=5", { text: "5" }],
    ["text=true", { text: "true" }],
    ["count=-1.5e3", { count: -1500 }],
    ["exact=false", { exact: false }],
    ["tags=a", { tags: ["a"] }],
    ["tags=1&tags=a%2Cb", { tags: ["1", "a,b"] }],
    ["tags=", { tags: [] }],
    ["sizes=1&sizes=2", { sizes: [1, 2] }],
    ["level=all", { level: "all" }],
    ["level=7", { level: 7 }],
    ["size=2", { size: 2 }],
    ["maybe=3", { maybe: 3 }],
    ["unknown=1&unknown=2", {}],
  ]
  for (const [search, expected] of cases) {
    assert.deepEqual(await read(search), expected, search)
  }
  // Nothing is guessed, so a typo is an error rather than another value.
  for (const search of [
    "count=",
    "count=0x10",
    "count=+5",
    "count=Infinity",
    "count=1e999",
    "count=1&count=2",
    "text=a&text=b",
    "exact=1",
    "exact=TRUE",
    "sizes=1&sizes=x",
    "level=some",
    "size=3",
  ]) {
    assert.equal(await read(search), "VALIDATION_FAILED", search)
  }
})

test("fields inside unions, recursion and transforms are read too", async () => {
  const { read } = serve(
    z.union([
      z.object({ by: z.literal("size"), size: z.number() }),
      z.object({ by: z.literal("name"), name: z.string() }),
    ])
  )
  assert.deepEqual(await read("by=size&size=3"), { by: "size", size: 3 })
  assert.deepEqual(await read("by=name&name=3"), { by: "name", name: "3" })

  const named = z.object({ count: z.number() }).meta({ id: "Counted" })
  const piped = serve(named.transform(({ count }) => ({ twice: count * 2 })))
  assert.deepEqual(await piped.read("count=4"), { twice: 8 })
})

test("a field that a URL can't carry fails at startup", () => {
  for (const field of [
    z.object({ a: z.string() }),
    z.record(z.string(), z.string()),
    z.array(z.object({ a: z.string() })),
    z.array(z.array(z.string())),
  ]) {
    assert.throws(
      () => serve(z.object({ filter: field })),
      /Query probe\.echo can't read "filter" from a URL/
    )
  }
  assert.doesNotThrow(() =>
    serve(z.object({ filter: z.union([z.string(), z.object({})]) }))
  )
})

test("what writeQuery writes, the adapter reads back", async () => {
  const { read } = serve(
    z.object({
      text: z.string(),
      tags: z.array(z.string()),
      sizes: z.array(z.number()),
    })
  )
  for (const input of [
    { text: "", tags: [], sizes: [] },
    { text: " a+b&c=d%20\n", tags: ["", ""], sizes: [0.1] },
    { text: "ünï 🙂", tags: ["&", "="], sizes: [1e21, -0.5] },
  ]) {
    assert.deepEqual(await read(writeQuery(input).toString()), input)
  }
})

test("OpenAPI documents the types of query parameters", () => {
  const { adapter } = serve(
    z.object({ count: z.number(), tags: z.array(z.string()).optional() })
  )
  const { paths } = JSON.parse(JSON.stringify(createOpenApiDocument([adapter])))
  const { parameters } = paths["/api/v1/probes/echo"].get
  assert.deepEqual(
    parameters.map(
      ({ name, schema }: { name: string; schema: { type: string } }) => [
        name,
        schema.type,
      ]
    ),
    [
      ["count", "number"],
      ["tags", "array"],
    ]
  )
})
