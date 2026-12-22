// OWASP API3:2023 and API8:2023, data exposure and security misconfiguration.
import assert from "node:assert/strict"
import { test } from "node:test"

import { z } from "zod"

import { password, startServer } from "./support/app.ts"
import { hiddenValue, internalDetail } from "./support/notes.ts"

test("responses never carry hashes, undeclared fields or internal errors", async (t) => {
  const server = await startServer(t)
  const headers = server.admin.session
  const ada = await server.signUp("ada")
  const note = await server.createNote(headers, "hello")
  const { key } = await server.createKey("ci")
  const responses = [
    await server.must("GET", "/api/v1/notes/about"),
    await server.must("GET", "/api/v1/auth/session", { headers }),
    await server.must("GET", "/api/v1/users", { headers }),
    await server.must("GET", `/api/v1/users/${ada.id}`, { headers }),
    await server.must("GET", `/api/v1/users/get-many?ids=${ada.id}`, {
      headers,
    }),
    await server.must("PATCH", `/api/v1/users/${ada.id}`, {
      headers,
      body: { name: "Ada" },
    }),
    await server.must("GET", `/api/v1/notes/${note}`, { headers }),
    await server.must("GET", "/api/v1/notes", { headers }),
    await server.must("GET", "/api/v1/auth/api-keys", { headers }),
  ]
  const failed = await server.call("GET", "/api/v1/notes/fail")
  assert.equal(failed.status, 500)
  assert.equal(failed.message, "Internal server error")
  for (const { text } of [...responses, failed]) {
    for (const secret of [
      "passwordHash",
      "tokenHash",
      "keyHash",
      key,
      "hidden",
      hiddenValue,
      internalDetail,
      "node_modules",
    ]) {
      assert.ok(!text.includes(secret), `${secret} in ${text}`)
    }
  }
  // The operator still gets the cause, under the ID the caller was given.
  const requestId = failed.headers.get("x-request-id") ?? "missing"
  assert.ok(
    server.logs.some(
      (line) => line.includes(internalDetail) && line.includes(requestId)
    )
  )
})

test("secrets stay out of the logs and the database", async (t) => {
  const server = await startServer(t)
  const ada = await server.signUp("ada")
  const { key } = await server.createKey("ci")
  const issued = await server.must("POST", "/api/v1/auth/password-resets", {
    headers: server.admin.session,
    body: { userId: ada.id },
  })
  const { token } = z.object({ token: z.string() }).parse(issued.data)
  await server.must("GET", "/api/v1/auth/session", { headers: ada.basic })
  const wrong = "a wrong password in a request"
  await server.call("POST", "/api/v1/auth/sign-in", {
    body: { email: ada.email, password: wrong },
  })
  // Invalid requests get logged too, and their URLs may hold secrets.
  await server.call("GET", `/nope?token=${token}`)
  await server.call("GET", `/api/v1/notes/fail?token=${token}`)
  await server.call("POST", "/api/v1/auth/sign-in", {
    body: { email: ada.email, password: [wrong] },
  })

  const places = {
    log: server.logs.join("\n"),
    database: await server.storedText(),
  }
  assert.ok(places.database.includes(ada.email), "Read the wrong files")
  for (const [place, text] of Object.entries(places)) {
    for (const [name, secret] of Object.entries({
      password,
      "wrong password": wrong,
      "session token": ada.session.cookie.split("=")[1],
      "API key": key,
      "reset token": token,
      "setup token": server.setupToken,
      "Basic credentials": ada.basic.authorization.split(" ")[1],
    })) {
      assert.ok(!text.includes(secret), `The ${place} holds the ${name}`)
    }
  }
})

test("a validation error doesn't repeat the input", async (t) => {
  const server = await startServer(t)
  const { status, text } = await server.call("POST", "/api/v1/auth/sign-in", {
    body: { email: "secret-input", password: { nested: "secret-input" } },
  })
  assert.equal(status, 400)
  assert.ok(!text.includes("secret-input"))
})

test("responses with user data are never cached or attributed to a product", async (t) => {
  const server = await startServer(t)
  const response = await server.must("GET", "/api/v1/auth/session", {
    headers: server.admin.session,
  })
  assert.equal(response.headers.get("cache-control"), "no-store")
  assert.equal(response.headers.get("server"), null)
  assert.equal(response.headers.get("x-powered-by"), null)
  // No site may read responses unless the app turns CORS on.
  assert.equal(response.headers.get("access-control-allow-origin"), null)
})

test("input can't reach SQL or object prototypes", async (t) => {
  const server = await startServer(t)
  const headers = server.admin.session
  const text = "'); DROP TABLE notes; --"
  const note = await server.createNote(headers, text)
  const { data } = await server.must("GET", `/api/v1/notes/${note}`, {
    headers,
  })
  assert.equal(z.object({ body: z.string() }).parse(data).body, text)

  const injected = encodeURIComponent("' OR '1'='1")
  for (const path of [
    `/api/v1/notes/${injected}`,
    `/api/v1/users/${injected}`,
    `/api/v1/auth/roles/permissions/${injected}`,
    "/api/v1/notes/__proto__",
    "/api/v1/auth/roles/permissions/constructor",
  ]) {
    assert.equal(
      (await server.call("GET", path, { headers })).status,
      404,
      path
    )
  }
  const cursor = await server.call("GET", `/api/v1/notes?cursor=${injected}`, {
    headers,
  })
  assert.equal(cursor.status, 400)
})
