import assert from "node:assert/strict"
import { test } from "node:test"

import { readQueryRequest, requestEnvelopeSchema } from "@def9/http"

const accepts = (input: unknown) =>
  requestEnvelopeSchema.safeParse({ method: "POST", pathname: "/", input })
    .success
const nested = (levels: number): unknown =>
  JSON.parse("[".repeat(levels) + "]".repeat(levels))

test("request input is plain JSON, at most 100 levels deep", () => {
  for (const input of [null, "", 0, false, [], {}, { a: [{ b: null }] }]) {
    assert.ok(accepts(input), JSON.stringify(input))
  }
  for (const input of [undefined, NaN, Infinity, 1n, new Date(), new Map()]) {
    assert.ok(!accepts(input), String(input))
  }
  assert.ok(!accepts({ a: undefined }))
  assert.ok(accepts(nested(100)))
  assert.ok(!accepts(nested(101)))
  assert.ok(!accepts(nested(100_000)))
})

test("input can't carry a prototype", () => {
  assert.ok(!accepts(JSON.parse('{"a":{"__proto__":{"admin":true}}}')))
  const { input } = readQueryRequest(
    new Request("http://localhost/notes?__proto__=x&limit=1")
  )
  assert.deepEqual(input, { limit: "1" })
})
