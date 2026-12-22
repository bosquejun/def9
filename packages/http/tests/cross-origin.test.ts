import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, mutation, query } from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import { z } from "zod"

const io = { auth: "public", input: z.object({}) } as const
const output = z.object({ calls: z.number() })
const votes = defineModule({
  id: "votes",
  contract: defineContract({
    operations: {
      count: query({ ...io, path: "/count", output }),
      cast: mutation({ ...io, path: "/cast", output }),
    },
  }),
})

function createVotes(allowedOrigins?: string[]) {
  let calls = 0
  const adapter = createRestAdapter(
    createModuleRunner(
      votes,
      defineHandlers(votes, {
        count: () => ({ calls }),
        cast: () => ({ calls: ++calls }),
      })
    ),
    { allowedOrigins }
  )
  return {
    calls: () => calls,
    send: (headers: Record<string, string>, method = "POST") =>
      adapter.handle({
        method,
        url: `http://api.example.com/api/v1/votes/${method === "GET" ? "count" : "cast"}`,
        headers: new Headers(headers),
      }),
  }
}

test("writes from another origin are refused before the handler runs", async () => {
  const app = createVotes()
  for (const headers of [
    { origin: "https://evil.example" },
    { origin: "https://www.example.com" },
    { origin: "http://api.example.com:8080" },
    { origin: "null" },
    { origin: "not a url" },
    { "sec-fetch-site": "cross-site" },
    { "sec-fetch-site": "same-site" },
    // The browser's own verdict wins over a matching Origin.
    { "sec-fetch-site": "cross-site", origin: "http://api.example.com" },
  ] as Record<string, string>[]) {
    const response = await app.send(headers)
    assert.equal(response.status, 403, JSON.stringify(headers))
    assert.equal((await response.json()).error.code, "ORIGIN_NOT_ALLOWED")
  }
  assert.equal(app.calls(), 0)
})

test("same-origin pages, direct navigation, and non-browser clients can write", async () => {
  const app = createVotes()
  for (const headers of [
    {},
    { origin: "http://api.example.com" },
    // A proxy that terminates HTTPS leaves the app seeing http.
    { origin: "https://api.example.com" },
    // A proxy that rewrites Host, when the browser vouches for the request.
    { "sec-fetch-site": "same-origin", origin: "https://app.example.com" },
    { "sec-fetch-site": "none" },
  ] as Record<string, string>[]) {
    const response = await app.send(headers)
    assert.equal(response.status, 200, JSON.stringify(headers))
  }
  assert.equal(app.calls(), 5)
})

test("reads work from any origin, and allowedOrigins lets a named one write", async () => {
  const foreign = {
    origin: "https://admin.example.com",
    "sec-fetch-site": "same-site",
  }
  assert.equal((await createVotes().send(foreign, "GET")).status, 200)
  const app = createVotes(["https://admin.example.com"])
  assert.equal((await app.send(foreign)).status, 200)
  const other = { ...foreign, origin: "https://other.example.com" }
  assert.equal((await app.send(other)).status, 403)
})

test("every response carries its request ID", async () => {
  const response = await createVotes().send({}, "GET")
  assert.match(response.headers.get("x-request-id") ?? "", /^req_/)
})
