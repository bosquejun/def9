import assert from "node:assert/strict"
import { test } from "node:test"

import { fastify } from "@def9/fastify"
import { errorEnvelopeSchema } from "@def9/http"

import { startNotes } from "../../../http/tests/support/notes-app.ts"

test("every host error uses the Def9 envelope", async (t) => {
  const send = await startNotes(t, fastify({ port: 0 }))
  const json = { "content-type": "application/json" }
  // The server refuses a declared length without reading the body, so sending
  // one would race with the server closing the connection.
  const large = { ...json, "content-length": "2000000" }
  for (const [path, options, status, code] of [
    ["/nope", {}, 404, "NOT_FOUND"],
    ["/api/v1/nope", { method: "POST" }, 404, "NOT_FOUND"],
    ["/api/v1/notes/%E0%A4%A", {}, 400, "INVALID_URL"],
    [
      "/api/v1/notes/save",
      { method: "POST", headers: large },
      413,
      "PAYLOAD_TOO_LARGE",
    ],
    [
      "/api/v1/notes/save",
      { method: "POST", headers: json, body: "{" },
      400,
      "INVALID_JSON",
    ],
  ] as const) {
    const response = await send(path, options)
    assert.equal(response.status, status, path)
    const { error } = errorEnvelopeSchema.parse(JSON.parse(response.text))
    assert.equal(error.code, code)
    assert.equal(response.headers["x-request-id"], error.requestId)
    assert.equal(response.headers["x-content-type-options"], "nosniff", path)
  }
})

test("the API reference still renders under its own content policy", async (t) => {
  const send = await startNotes(t, fastify({ port: 0, scalar: true }))
  const docs = await send("/api/docs/")
  assert.equal(docs.status, 200)
  assert.equal(docs.headers["x-frame-options"], "DENY")
  // A stricter policy would block the reference's own script.
  assert.equal(
    docs.headers["content-security-policy"],
    "frame-ancestors 'none'"
  )
  const refused = await send("/api/docs", { headers: { host: "evil.example" } })
  assert.equal(refused.status, 403)
})
