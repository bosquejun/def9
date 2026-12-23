// OWASP API8:2023 and API10:2023: input that code behind the API might trust.
import assert from "node:assert/strict"
import { test } from "node:test"

import { startServer, type Server } from "./support/app.ts"
import { hostileRequests } from "./support/input.ts"

/** Real records for the item routes. DELETE keeps its made-up ID. */
async function createRecords(server: Server) {
  const user = await server.signUp("target")
  const role = await server.createRole("target", [])
  const note = await server.createNote(server.admin.session, "target")
  // The admin pays for something, so their own invoices are real too.
  await server.subscribe(server.admin.session)
  const { store } = server.stripe
  const [invoice] = store.invoices.keys()
  const event = store.events.at(-1)?.id
  return (method: string, path: string) => {
    if (method === "DELETE") return undefined
    if (path.includes("/billing/events/")) return event
    if (/\/(customer-)?invoices\//.test(path)) return invoice
    if (path.includes("/billing/customers/")) return server.admin.id
    if (/\/users\/|\/assignments\//.test(path)) return user.id
    if (path.includes("/roles/")) return role
    return note
  }
}

/** JSON Schema can't say that a name is trimmed before its length is checked. */
const isBlank = ({ body }: { body?: unknown }) =>
  Object.values(body ?? {}).includes(" ")

test("bad input never crashes a route, and is accepted only as documented", async (t) => {
  const server = await startServer(t, { limits: false })
  const idFor = await createRecords(server)
  const problems = new Set<string>()
  let sent = 0
  for (const route of server.reference.routes) {
    // This route always fails, to test what its error reveals.
    if (route.path === "/api/v1/notes/fail") continue
    // Signing out ends the session in use, so it gets its own.
    const { session: headers } =
      route.path === "/api/v1/auth/sign-out"
        ? await server.signUp("leaving")
        : server.admin
    const id = idFor(route.method, route.path)
    for (const { path, ...request } of hostileRequests(route, route.body, id)) {
      sent++
      const label = `${route.name} ${JSON.stringify({ path, ...request }).slice(0, 160)}`
      try {
        const { status, code } = await server.call(route.method, path, {
          ...request,
          headers: { ...headers, ...request.headers },
        })
        if (status >= 500) problems.add(`${status} ${label}`)
        if (!route.body || request.body === undefined || request.headers) {
          continue
        }
        const documented = server.reference.accepts(route.body, request.body)
        if (status < 300 && !documented) problems.add(`accepted ${label}`)
        if (code === "VALIDATION_FAILED" && documented && !isBlank(request)) {
          problems.add(`refused ${label}`)
        }
      } catch (error) {
        problems.add(`${(error as Error).message.slice(0, 300)} <- ${label}`)
      }
    }
  }
  t.diagnostic(`${sent} requests`)
  assert.deepEqual([...problems], [])
})

test("a body nested too deeply is refused before it reaches a module", async (t) => {
  const server = await startServer(t)
  const nested = (levels: number) =>
    server.call("POST", "/api/v1/notes", {
      headers: server.admin.session,
      raw: `{"title":"a","unknown":${"[".repeat(levels)}${"]".repeat(levels)}}`,
    })
  assert.notEqual((await nested(99)).code, "INVALID_JSON")
  for (const levels of [100, 5000, 100_000]) {
    const { status, code } = await nested(levels)
    assert.deepEqual([status, code], [400, "INVALID_JSON"])
  }
  // Nothing was unexpected, so nothing fills the error log.
  assert.ok(!server.logs.some((line) => line.includes('"level":"error"')))
})
