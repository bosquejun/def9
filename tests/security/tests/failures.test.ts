// What callers see when the app's own parts fail.
import assert from "node:assert/strict"
import { test } from "node:test"

import { password, startServer } from "./support/app.ts"

test("a broken database fails every request safely, and the app recovers", async (t) => {
  const server = await startServer(t, { limits: false })
  const ada = await server.signUp("ada")
  const key = await server.createKey("ci")
  const note = await server.createNote(ada.session, "kept")
  const calls = [
    ["GET", "/api/v1/notes", { headers: ada.session }],
    ["GET", "/api/v1/notes", { headers: key.bearer }],
    ["GET", `/api/v1/notes/${note}`, { headers: ada.session }],
    ["POST", "/api/v1/notes", { headers: ada.session, body: { body: "x" } }],
    ["POST", "/api/v1/auth/sign-in", { body: { email: ada.email, password } }],
  ] as const
  assert.equal((await server.call("GET", "/api/health")).status, 200)

  const repair = await server.breakDatabase()
  const health = await server.call("GET", "/api/health")
  assert.deepEqual([health.status, health.code], [503, "UNAVAILABLE"])
  for (const [method, path, options] of calls) {
    const { status, code, text } = await server.call(method, path, options)
    // Never 401: a client would sign its user out over a server problem.
    assert.deepEqual([status, code], [500, "INTERNAL"], `${method} ${path}`)
    assert.ok(
      !/sqlite|postgres|malformed|not a database|role|log in|select/i.test(
        text
      ),
      text
    )
  }
  // Public routes that don't need the database keep working.
  assert.equal((await server.call("GET", "/api/v1/notes/about")).status, 200)
  assert.ok(
    server.logs.some((line) =>
      /not a database|malformed|not permitted to log in/.test(line)
    ),
    "the cause is in the logs"
  )

  await repair()
  assert.equal((await server.call("GET", "/api/health")).status, 200)
  for (const [method, path, options] of calls) {
    await server.must(method, path, options)
  }
})
