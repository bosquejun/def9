// OWASP API5:2023, broken function level authorization.
import assert from "node:assert/strict"
import { test } from "node:test"

import { password, startServer, type Server } from "./support/app.ts"
import { returnTo } from "./support/providers.ts"

/**
 * Who may call each route: "public", "signed-in", or the permission it needs.
 * Written by hand on purpose. A new route fails the first test until someone
 * decides who may call it.
 */
const access: Record<string, string> = {
  "GET /api/v1/auth/setup": "public",
  "POST /api/v1/auth/setup": "public",
  "GET /api/v1/auth/sign-up": "public",
  "POST /api/v1/auth/sign-up": "public",
  "POST /api/v1/auth/sign-in": "public",
  "POST /api/v1/auth/reset-password": "public",
  "GET /api/v1/auth/sign-in-providers": "public",
  "POST /api/v1/auth/provider-sign-in": "public",
  "POST /api/v1/auth/provider-sign-in/finish": "public",
  // Its token says who is calling, so there is nothing else to check.
  "POST /api/v1/auth/token-account": "public",
  "POST /api/v1/auth/token-account/connect": "signed-in",
  "GET /api/v1/auth/session": "signed-in",
  "POST /api/v1/auth/change-password": "signed-in",
  "POST /api/v1/auth/set-password": "signed-in",
  "GET /api/v1/auth/sign-in-methods": "signed-in",
  "POST /api/v1/auth/identities/connect": "signed-in",
  "DELETE /api/v1/auth/identities/{id}": "signed-in",
  "GET /api/v1/auth/api-keys": "auth:apiKeys.manage",
  "POST /api/v1/auth/api-keys": "auth:apiKeys.manage",
  "POST /api/v1/auth/api-keys/revoke": "auth:apiKeys.manage",
  "POST /api/v1/auth/password-resets": "auth:users.update",
  "GET /api/v1/auth/roles": "auth:roles.manage",
  "POST /api/v1/auth/roles": "auth:roles.manage",
  "GET /api/v1/auth/roles/get-many": "auth:roles.manage",
  "GET /api/v1/auth/roles/{id}": "auth:roles.manage",
  "PATCH /api/v1/auth/roles/{id}": "auth:roles.manage",
  "DELETE /api/v1/auth/roles/{id}": "auth:roles.manage",
  "GET /api/v1/auth/roles/names": "auth:roles.manage",
  // Lists only roles the caller could give without raising anyone's access.
  "GET /api/v1/auth/roles/choices": "signed-in",
  "GET /api/v1/auth/roles/permissions": "auth:roles.manage",
  "GET /api/v1/auth/roles/permissions/{id}": "auth:roles.manage",
  "PUT /api/v1/auth/roles/permissions/{id}": "auth:roles.manage",
  "GET /api/v1/auth/roles/members/{id}": "auth:roles.manage",
  "GET /api/v1/auth/roles/assignments/{id}": "auth:roles.manage",
  "POST /api/v1/auth/roles/assignments": "auth:roles.manage",
  "POST /api/v1/auth/roles/assignments/remove": "auth:roles.manage",
  "GET /api/v1/users": "auth:users.list",
  "GET /api/v1/users/me": "signed-in",
  "PATCH /api/v1/users/me": "signed-in",
  "GET /api/v1/users/{id}": "auth:users.get",
  "GET /api/v1/users/get-many": "auth:users.get",
  "PATCH /api/v1/users/{id}": "auth:users.update",
  "DELETE /api/v1/users/{id}": "auth:users.remove",
  "GET /api/v1/notes": "signed-in",
  "POST /api/v1/notes": "signed-in",
  "GET /api/v1/notes/get-many": "signed-in",
  "GET /api/v1/notes/{id}": "signed-in",
  "PATCH /api/v1/notes/{id}": "signed-in",
  "DELETE /api/v1/notes/{id}": "signed-in",
  "GET /api/v1/notes/archive": "notes:archive.list",
  "GET /api/v1/notes/archive/{id}": "notes:archive.get",
  "PATCH /api/v1/notes/archive/{id}": "notes:archive.update",
  "DELETE /api/v1/notes/archive/{id}": "notes:archive.remove",
  "GET /api/v1/notes/about": "public",
  // Marked for visitors, but closed until the public role grants it.
  "GET /api/v1/notes/board": "notes:board",
  "POST /api/v1/notes/purge": "notes:moderate",
  "GET /api/v1/notes/fail": "public",
  "GET /api/health": "public",
  "GET /api/v1/billing/plans": "public",
  // Everyone pays for themselves here. See billing.test.ts for organizations.
  "GET /api/v1/billing/account": "signed-in",
  "POST /api/v1/billing/account/refresh": "signed-in",
  "POST /api/v1/billing/checkout": "signed-in",
  "POST /api/v1/billing/subscription/change": "signed-in",
  "POST /api/v1/billing/subscription/cancel": "signed-in",
  "POST /api/v1/billing/subscription/resume": "signed-in",
  "POST /api/v1/billing/portal": "signed-in",
  "GET /api/v1/billing/invoices": "signed-in",
  "GET /api/v1/billing/invoices/{id}": "signed-in",
  "GET /api/v1/billing/overview": "billing:customers.read",
  "GET /api/v1/billing/customers": "billing:customers.read",
  "GET /api/v1/billing/customers/{id}": "billing:customers.read",
  "POST /api/v1/billing/customers/refresh/{id}": "billing:customers.manage",
  "POST /api/v1/billing/customers/cancel/{id}": "billing:customers.manage",
  "POST /api/v1/billing/customers/resume/{id}": "billing:customers.manage",
  "GET /api/v1/billing/customer-invoices": "billing:customers.read",
  "GET /api/v1/billing/customer-invoices/{id}": "billing:customers.read",
  "GET /api/v1/billing/mode": "billing:customers.read",
  "GET /api/v1/billing/setup": "billing:customers.read",
  "POST /api/v1/billing/setup/refresh-plans": "billing:customers.manage",
  "GET /api/v1/billing/events": "billing:customers.read",
  "POST /api/v1/billing/events/retry/{id}": "billing:customers.manage",
  // Anyone can call it, and only what the provider signed gets further.
  "POST /api/v1/billing/webhooks/payments": "public",
  "GET /api/v1/auth/sessions": "signed-in",
  "DELETE /api/v1/auth/sessions/{id}": "signed-in",
  // Near the end, because it ends every other session of the caller.
  "POST /api/v1/auth/sessions/revoke-others": "signed-in",
  // Last, because it ends the session the other calls use.
  "POST /api/v1/auth/sign-out": "signed-in",
}

/**
 * Routes on accounts, API keys and what a person pays for, which refuse every
 * API key whatever its roles, with input that gets a person past validation.
 */
const peopleOnly: Record<string, Record<string, unknown> | undefined> = {
  "GET /api/v1/auth/session": undefined,
  "GET /api/v1/users/me": undefined,
  "PATCH /api/v1/users/me": { name: "Robot" },
  "POST /api/v1/auth/sign-out": {},
  "POST /api/v1/auth/change-password": {
    currentPassword: password,
    newPassword: "another long password",
  },
  "POST /api/v1/auth/set-password": { password },
  "GET /api/v1/auth/sign-in-methods": undefined,
  "POST /api/v1/auth/identities/connect": { provider: "google", returnTo },
  "DELETE /api/v1/auth/identities/{id}": {},
  "POST /api/v1/auth/password-resets": { userId: "missing" },
  "GET /api/v1/auth/api-keys": undefined,
  "POST /api/v1/auth/api-keys": { name: "minted" },
  "POST /api/v1/auth/api-keys/revoke": { id: "missing" },
  "GET /api/v1/auth/sessions": undefined,
  "DELETE /api/v1/auth/sessions/{id}": {},
  "POST /api/v1/auth/sessions/revoke-others": {},
  "GET /api/v1/billing/account": undefined,
  "POST /api/v1/billing/account/refresh": {},
  "POST /api/v1/billing/checkout": { plan: "pro", interval: "month" },
  "POST /api/v1/billing/subscription/change": {
    plan: "pro",
    interval: "month",
  },
  "POST /api/v1/billing/subscription/cancel": {},
  "POST /api/v1/billing/subscription/resume": {},
  "POST /api/v1/billing/portal": {},
  "GET /api/v1/billing/invoices": undefined,
  "GET /api/v1/billing/invoices/{id}": undefined,
}

/**
 * Calls a route with empty input. Access is checked first, so a caller who may
 * use the route gets past it, to an invalid input or a missing record.
 */
async function outcome(
  server: Server,
  route: string,
  headers: Record<string, string>
) {
  const [method, path] = route.split(" ")
  const response = await server.call(method, path.replace("{id}", "missing"), {
    headers,
    body: method === "GET" ? undefined : {},
  })
  if (response.code === "SIGN_IN_REQUIRED") return "allowed"
  if (response.status === 401) return "unauthenticated"
  if (response.status === 403) return "forbidden"
  const reached = /^(Route|Operation) not found$/.test(response.message ?? "")
    ? "missing"
    : "allowed"
  const crashed = response.status >= 500 && route !== "GET /api/v1/notes/fail"
  return crashed ? "crashed" : reached
}

async function assertAccess(
  server: Server,
  caller: string,
  headers: Record<string, string>,
  expected: (needs: string) => string
) {
  const actual: Record<string, string> = {}
  for (const route of Object.keys(access)) {
    actual[route] = await outcome(server, route, headers)
  }
  assert.deepEqual(
    actual,
    Object.fromEntries(
      Object.entries(access).map(([route, needs]) => [route, expected(needs)])
    ),
    `Access of ${caller}`
  )
}

test("every documented route has a decided access level", async (t) => {
  const server = await startServer(t)
  assert.deepEqual(
    server.reference.routes.map(({ name }) => name).sort(),
    Object.keys(access).sort()
  )
})

test("anonymous callers reach only public routes, whatever they send", async (t) => {
  const server = await startServer(t)
  const callers: Record<string, Record<string, string>> = {
    "no credentials": {},
    "an unknown key": { authorization: `Bearer def9_${"a".repeat(43)}` },
    "an unknown session": { cookie: `__Host-def9_session=${"a".repeat(43)}` },
  }
  for (const [caller, headers] of Object.entries(callers)) {
    await assertAccess(server, caller, headers, (needs) =>
      needs === "public" ? "allowed" : "unauthenticated"
    )
  }
})

test("a user without roles is refused every route that needs a permission", async (t) => {
  const server = await startServer(t)
  const user = await server.signUp("user")
  await assertAccess(server, "a user", user.session, (needs) =>
    needs.includes(":") ? "forbidden" : "allowed"
  )
})

test("a system admin reaches every route", async (t) => {
  const server = await startServer(t)
  await assertAccess(server, "an admin", server.admin.session, () => "allowed")
})

test("each permission opens only its own routes, for users and API keys", async (t) => {
  const server = await startServer(t)
  const permissions = new Set(
    Object.values(access).filter((needs) => needs.includes(":"))
  )
  // All created first, since the calls below use up the sign-up limit.
  const callers = []
  for (const permission of permissions) {
    const name = permission.replace(/\W/g, "-")
    const user = await server.signUpWith(name, [permission])
    const key = await server.createKey(name, [user.roleId])
    callers.push({ permission, credentials: [user.session, key.bearer] })
  }
  for (const { permission, credentials } of callers) {
    for (const headers of credentials) {
      await assertAccess(server, permission, headers, (needs) =>
        !needs.includes(":") || needs === permission ? "allowed" : "forbidden"
      )
    }
  }
})

test("an API key without roles reaches no route that needs a permission", async (t) => {
  const server = await startServer(t)
  // Made by an admin, whose access it must not inherit.
  const key = await server.createKey("bare")
  await assertAccess(server, "a key", key.bearer, (needs) =>
    needs.includes(":") ? "forbidden" : "allowed"
  )
})

test("no API key can act on accounts or keys, even with every permission", async (t) => {
  const server = await startServer(t)
  const key = await server.createKey("robot", ["rol_system_admin-built-in"])
  const junk = { cookie: `__Host-def9_session=${"a".repeat(43)}` }
  for (const [route, body] of Object.entries(peopleOnly)) {
    const [method, path] = route.split(" ")
    for (const headers of [key.bearer, { ...key.bearer, ...junk }]) {
      const { status, code } = await server.call(method, path, {
        headers,
        body,
      })
      assert.deepEqual([status, code], [403, "SIGN_IN_REQUIRED"], route)
    }
  }
})

test("a role's grants and removal apply to the next request", async (t) => {
  const server = await startServer(t)
  const user = await server.signUpWith("lister", ["auth:users.list"])
  const list = () =>
    server.call("GET", "/api/v1/users", { headers: user.session })
  assert.equal((await list()).status, 200)
  await server.must("POST", "/api/v1/auth/roles/assignments/remove", {
    headers: server.admin.session,
    body: { userId: user.id, roleId: user.roleId },
  })
  assert.equal((await list()).status, 403)
})
