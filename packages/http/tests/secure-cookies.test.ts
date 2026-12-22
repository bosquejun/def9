import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineContract,
  defineModule,
  mutation,
  successOutput,
} from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { createRestAdapter, type RestAdapterOptions } from "@def9/http"
import { z } from "zod"

const module = defineModule({
  id: "login",
  contract: defineContract({
    operations: {
      start: mutation({
        auth: "public",
        input: z.object({}),
        output: successOutput,
      }),
    },
  }),
})
const runner = createModuleRunner(
  module,
  defineHandlers(module, {
    start({ session }) {
      session.set("t".repeat(43), { expiresAt: "2099-01-01T00:00:00.000Z" })
      return { success: true }
    },
  })
)

async function cookieFor(url: string, options?: RestAdapterOptions) {
  const response = await createRestAdapter(runner, options).handle(
    new Request(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: "{}",
    })
  )
  const cookie = response.headers.get("set-cookie")
  assert.ok(cookie)
  return cookie
}

test("session cookies are secure by default, even over plain HTTP", async () => {
  // Behind a TLS-terminating proxy the app sees plain HTTP.
  for (const url of [
    "http://api.internal/api/v1/logins/start",
    "https://example.test/api/v1/logins/start",
  ]) {
    assert.match(await cookieFor(url), /^__Host-def9_session=t+;.*; Secure$/)
  }
})

test("turning secure cookies off affects only plain HTTP, and the option wins over the environment", async (t) => {
  t.after(() => delete process.env.DEF9_SECURE_COOKIES)
  const plain = "http://localhost/api/v1/logins/start"
  const secure = "https://example.test/api/v1/logins/start"
  process.env.DEF9_SECURE_COOKIES = "false"
  assert.match(await cookieFor(plain), /^def9_session=t+;/)
  assert.doesNotMatch(await cookieFor(plain), /Secure/)
  assert.match(await cookieFor(secure), /^__Host-def9_session=.*; Secure$/)
  assert.match(
    await cookieFor(plain, { secureCookies: true }),
    /^__Host-def9_session=/
  )
  delete process.env.DEF9_SECURE_COOKIES
  assert.match(
    await cookieFor(plain, { secureCookies: false }),
    /^def9_session=/
  )
  // An invalid value falls back to secure; the config check reports it.
  process.env.DEF9_SECURE_COOKIES = "sometimes"
  assert.match(await cookieFor(plain), /^__Host-def9_session=/)
})
