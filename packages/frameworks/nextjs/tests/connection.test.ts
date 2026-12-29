import assert from "node:assert/strict"
import { test } from "node:test"

import { nextjs } from "@def9/nextjs/config"
import { ZodError } from "zod"

import { createConnectionReader } from "../dist/connection.js"

const read = (
  options: { trustProxy?: string[]; onVercel?: boolean },
  headers: Record<string, string>
) =>
  createConnectionReader({ trustProxy: [], onVercel: false, ...options })(
    new Headers(headers)
  )

test("an address that nobody vouches for never counts", () => {
  const { ip, host } = read(
    {},
    {
      host: "app.example.com",
      "x-forwarded-for": "192.0.2.1",
      "x-forwarded-host": "evil.example",
    }
  )
  assert.equal(ip, "0.0.0.0")
  assert.equal(host, "app.example.com")
})

test("behind a named proxy, the caller is the last address that isn't one", () => {
  const trustProxy = ["10.0.0.0/8", "2001:db8::1"]
  for (const [forwarded, ip] of [
    ["192.0.2.1", "192.0.2.1"],
    // The first one is what the caller claims.
    ["198.51.100.9, 192.0.2.1", "192.0.2.1"],
    ["198.51.100.9, 192.0.2.1, 10.1.2.3, 2001:db8::1", "192.0.2.1"],
    ["10.1.2.3", "0.0.0.0"],
    ["192.0.2.1, nonsense, 10.1.2.3", "0.0.0.0"],
  ]) {
    assert.equal(
      read({ trustProxy }, { "x-forwarded-for": forwarded }).ip,
      ip,
      forwarded
    )
  }
})

test("Vercel's own headers are believed", () => {
  assert.deepEqual(
    read(
      { onVercel: true },
      {
        host: "internal",
        "x-forwarded-for": "192.0.2.1",
        "x-forwarded-host": "app.example.com",
        "x-forwarded-proto": "https",
      }
    ),
    { host: "app.example.com", secure: true, ip: "192.0.2.1" }
  )
})

test("a proxy has to be an address", () => {
  for (const trustProxy of ["true", "10.0.0.0/33", "proxy.internal", ""]) {
    assert.throws(() => nextjs({ trustProxy }), ZodError, trustProxy)
  }
})
