import assert from "node:assert/strict"
import { test } from "node:test"

import type { FrameworkProvider } from "@def9/core/adapters"
import { errorEnvelopeSchema, healthPath } from "@def9/http"

import { startNotes } from "./notes-app.ts"

const page = "https://app.example.com"
const read = "/api/v1/notes"
const save = "/api/v1/notes/save"
/** Every kind of answer a host gives: operations, its own routes, and errors. */
const answers = [
  [read, 200],
  [healthPath, 200],
  ["/nope", 404],
  ["/api/v1/nope", 404],
  ["/api/v1/notes/%E0%A4%A", 400],
] as const

function errorCode(text: string) {
  return errorEnvelopeSchema.parse(JSON.parse(text)).error.code
}

/** The browser protections every framework adapter must apply. */
export function testHostProtection(
  name: string,
  {
    local,
    proxied,
  }: {
    /** Listens on 127.0.0.1, on any free port, without a proxy. */
    local: () => FrameworkProvider
    /** The same, trusting a proxy at 127.0.0.1. */
    proxied: () => FrameworkProvider
  }
) {
  test(`${name}: every response carries the security headers`, async (t) => {
    const send = await startNotes(t, proxied())
    for (const [path, status] of answers) {
      const { status: actual, headers } = await send(path)
      assert.equal(actual, status, path)
      assert.equal(headers["x-content-type-options"], "nosniff", path)
      assert.equal(headers["x-frame-options"], "DENY", path)
      assert.equal(headers["referrer-policy"], "no-referrer", path)
      assert.equal(headers["cross-origin-resource-policy"], "same-origin", path)
      assert.equal(
        headers["content-security-policy"],
        "default-src 'none'; frame-ancestors 'none'",
        path
      )
      assert.equal(headers["strict-transport-security"], undefined, path)
    }
    const secure = await send(read, {
      headers: { "x-forwarded-proto": "https" },
    })
    assert.equal(
      secure.headers["strict-transport-security"],
      "max-age=31536000"
    )
  })

  test(`${name}: a local server only answers to local names`, async (t) => {
    const send = await startNotes(t, local())
    for (const host of [
      "localhost:1",
      "app.localhost",
      "127.0.0.1",
      "[::1]:80",
    ])
      assert.equal((await send(read, { headers: { host } })).status, 200, host)
    for (const host of [
      "evil.example",
      "localhost.evil.example",
      "127.0.0.1.nip.io",
    ]) {
      const refused = await send(read, { headers: { host } })
      assert.equal(refused.status, 403, host)
      assert.equal(errorCode(refused.text), "HOST_NOT_ALLOWED")
    }
  })

  test(`${name}: a proxy or an allowed origin opens a local server to its name`, async (t) => {
    const headers = { host: "app.example.com" }
    const behind = await startNotes(t, proxied())
    assert.equal((await behind(read, { headers })).status, 200)
    const allowed = await startNotes(t, local(), { allowedOrigins: [page] })
    assert.equal((await allowed(read, { headers })).status, 200)
  })

  test(`${name}: only allowed origins may write from another site`, async (t) => {
    const write = { method: "POST", headers: { origin: page } }
    const closed = await startNotes(t, local())
    const refused = await closed(save, write)
    assert.equal(refused.status, 403)
    assert.equal(errorCode(refused.text), "ORIGIN_NOT_ALLOWED")
    const open = await startNotes(t, local(), { allowedOrigins: [page] })
    assert.equal((await open(save, write)).status, 200)
  })

  test(`${name}: CORS is off unless the app turns it on`, async (t) => {
    const send = await startNotes(t, local(), { allowedOrigins: [page] })
    const preflight = await send(save, {
      method: "OPTIONS",
      headers: { origin: page, "access-control-request-method": "POST" },
    })
    assert.equal(preflight.status, 405)
    for (const { headers } of [
      preflight,
      await send(read, { headers: { origin: page } }),
    ]) {
      const cors = Object.keys(headers).filter((key) =>
        key.startsWith("access-control-")
      )
      assert.deepEqual(cors, [])
    }
  })

  test(`${name}: with CORS, allowed origins can read every answer`, async (t) => {
    const send = await startNotes(t, local(), {
      allowedOrigins: [page],
      cors: true,
    })
    for (const [path, status] of answers) {
      const response = await send(path, { headers: { origin: page } })
      assert.equal(response.status, status, path)
      assert.equal(response.headers["access-control-allow-origin"], page, path)
      assert.equal(
        response.headers["access-control-allow-credentials"],
        "true",
        path
      )
      assert.equal(response.headers.vary, "Origin", path)
    }

    const preflight = await send(save, {
      method: "OPTIONS",
      headers: {
        origin: page,
        "access-control-request-method": "POST",
        "access-control-request-headers": "content-type,idempotency-key",
      },
    })
    assert.equal(preflight.status, 204)
    assert.equal(preflight.text, "")
    assert.equal(preflight.headers["access-control-allow-origin"], page)
    const allowed = String(preflight.headers["access-control-allow-headers"])
    for (const header of [
      "content-type",
      "authorization",
      "def9-tenant",
      "idempotency-key",
    ])
      assert.ok(allowed.split(", ").includes(header), header)

    const written = await send(save, {
      method: "POST",
      headers: {
        origin: page,
        "sec-fetch-site": "same-site",
        "content-type": "application/json",
      },
      body: "{}",
    })
    assert.equal(written.status, 200)
    assert.equal(written.headers["access-control-allow-origin"], page)
  })

  test(`${name}: with CORS, other origins still get nothing`, async (t) => {
    const send = await startNotes(t, local(), {
      allowedOrigins: [page],
      cors: true,
    })
    for (const origin of [
      "https://evil.example",
      "https://app.example.com.evil.example",
      "http://app.example.com",
      "null",
    ]) {
      const preflight = await send(save, {
        method: "OPTIONS",
        headers: { origin, "access-control-request-method": "POST" },
      })
      assert.equal(preflight.status, 405, origin)
      const answer = await send(read, { headers: { origin } })
      const written = await send(save, { method: "POST", headers: { origin } })
      assert.equal(written.status, 403, origin)
      for (const { headers } of [preflight, answer, written]) {
        assert.equal(headers["access-control-allow-origin"], undefined, origin)
        // A cache must not give this answer to an allowed origin.
        assert.equal(headers.vary, "Origin", origin)
      }
    }
  })
}
