import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import {
  Def9Error,
  defineContract,
  defineModule,
  definePermissions,
  query,
} from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import { z } from "zod"

import { admin, startApp } from "./support/app.ts"

const dayMs = 24 * 60 * 60 * 1000
const permissions = definePermissions({ read: { description: "Read" } })
const caller = z.object({
  id: z.string(),
  kind: z.string(),
  name: z.unknown(),
  roles: z.unknown(),
})
const io = { input: z.object({}), output: caller }
const reports = defineModule({
  id: "report",
  contract: defineContract({
    permissions,
    operations: {
      read: query({ ...io, auth: permissions.read }),
      whoami: query(io),
    },
  }),
  server: async (): Promise<unknown> => ({ default: handlers }),
})
const handlers = defineHandlers(reports, {
  read: ({ authUser, actor }) => describe(authUser, actor),
  whoami: ({ authUser, actor }) => describe(authUser, actor),
})
function describe(
  { id, name, roles }: { id: string; name?: unknown; roles?: unknown },
  { kind }: { kind: string }
) {
  return { id, kind, name: name ?? null, roles: roles ?? null }
}

async function start(t: TestContext, options: Parameters<typeof auth>[0] = {}) {
  const server = await startApp(
    auth({ strategies: [session(), bearer({ ttlDays: 30 })], ...options }),
    undefined,
    { modules: [reports] }
  )
  t.after(() => server.close())
  const manage = server.app.api(auth).asSystem("test")
  const { data: reader } = await manage.createRole({ name: "reader" })
  await manage.setRolePermissions({
    id: reader.id,
    permissions: ["report:read"],
  })
  /** What a key's caller looks like to another module, or the failure code. */
  const visit = async (key: string, operation: "read" | "whoami" = "read") => {
    const runner = server.app.modules.find(({ id }) => id === "report")
    const result = await runner?.invoke(
      operation,
      {},
      { credentials: { authorization: `Bearer ${key}` } }
    )
    return result?.kind === "success" ? caller.parse(result.data) : result?.kind
  }
  return { ...server, manage, reader, visit }
}

const failsWith = (code: string) => (failure: unknown) =>
  failure instanceof Def9Error && failure.code === code

test("an API key is a service with the permissions of its roles", async (t) => {
  const { manage, reader, visit } = await start(t)
  const { data: bare } = await manage.createApiKey({ name: "bare" })
  assert.deepEqual(bare.roles, [])
  assert.equal(await visit(bare.key), "forbidden")

  const { data: key } = await manage.createApiKey({
    name: "CI",
    roleIds: [reader.id, reader.id],
  })
  assert.match(key.key, /^def9_[\w-]{43}$/)
  assert.deepEqual(key.roles, [{ id: reader.id, name: "reader" }])
  assert.deepEqual(await visit(key.key), {
    id: key.id,
    kind: "service",
    name: "CI",
    roles: ["reader"],
  })

  // Roles are read on each request.
  await manage.setRolePermissions({ id: reader.id, permissions: [] })
  assert.equal(await visit(key.key), "forbidden")
  await manage.roles.remove({ id: reader.id })
  const left = await visit(key.key, "whoami")
  assert.ok(typeof left === "object")
  assert.deepEqual(left.roles, [])

  await manage.revokeApiKey({ id: key.id })
  assert.equal(await visit(key.key, "whoami"), "unauthenticated")
  await assert.rejects(
    manage.revokeApiKey({ id: key.id }),
    failsWith("API_KEY_NOT_FOUND")
  )
})

test("keys outlive the user who created them, and the list shows who that was", async (t) => {
  const { app, call, manage, reader, visit } = await start(t)
  const body = { email: "ada@example.test", password: "correct horse" }
  const ada = await call("/sign-up", { method: "POST", body })
  const { id } = ada.body.data.user
  const { data: role } = await manage.createRole({ name: "integrator" })
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["auth:apiKeys.manage", "report:read"],
  })
  await manage.assignRole({ userId: id, roleId: role.id })
  const asAda = app.api(auth).as({ id })
  const { data: first } = await asAda.createApiKey({
    name: "first",
    roleIds: [reader.id],
  })
  await manage.createApiKey({ name: "second" })
  await manage.users.remove({ id })
  assert.ok(typeof (await visit(first.key)) === "object")

  const { data: listed, meta } = await manage.listApiKeys({ limit: 1 })
  assert.equal(listed.length, 1)
  const rest = await manage.listApiKeys({
    cursor: meta.pagination.nextCursor ?? undefined,
  })
  const keys = [...listed, ...rest.data]
  assert.deepEqual(
    keys
      .map(({ name, createdBy, roles }) => [name, createdBy, roles.length])
      .sort(),
    [
      ["first", id, 1],
      ["second", "system", 0],
    ]
  )
  assert.ok(!JSON.stringify(keys).includes("def9_"))
})

test("nobody can create a key with more access than they have", async (t) => {
  const { app, call, manage, reader } = await start(t)
  const body = { email: "ada@example.test", password: "correct horse" }
  const ada = await call("/sign-up", { method: "POST", body })
  const { id } = ada.body.data.user
  const asAda = app.api(auth).as({ id })
  await assert.rejects(
    asAda.createApiKey({ name: "x" }),
    failsWith("FORBIDDEN")
  )

  const { data: role } = await manage.createRole({ name: "key-manager" })
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["auth:apiKeys.manage"],
  })
  await manage.assignRole({ userId: id, roleId: role.id })
  for (const roleId of [reader.id, "rol_system_admin-built-in"]) {
    await assert.rejects(
      asAda.createApiKey({ name: "x", roleIds: [roleId] }),
      failsWith("ROLE_NOT_ALLOWED")
    )
  }
  await assert.rejects(
    asAda.createApiKey({ name: "x", roleIds: ["rol_missing"] }),
    failsWith("ROLE_NOT_FOUND")
  )
  assert.deepEqual((await manage.listApiKeys()).data, [])
  await asAda.createApiKey({ name: "own access", roleIds: [role.id] })
})

test("API keys expire, default to bearer({ ttlDays }), and can't outlive it", async (t) => {
  const { manage, visit } = await start(t)
  const { data: long } = await manage.createApiKey({ name: "CI" })
  const lifetime = Date.parse(long.expiresAt) - Date.parse(long.createdAt)
  assert.equal(Math.round(lifetime / dayMs), 30)
  await assert.rejects(
    manage.createApiKey({ name: "Forever", expiresInDays: 31 }),
    (failure: unknown) => {
      assert.ok(failsWith("API_KEY_TTL_TOO_LONG")(failure))
      assert.deepEqual((failure as Def9Error).details, { maxDays: 30 })
      return true
    }
  )
  const { data: short } = await manage.createApiKey({
    name: "Deploy",
    expiresInDays: 1,
  })
  assert.ok(typeof (await visit(short.key, "whoami")) === "object")
  t.mock.timers.enable({ apis: ["Date"], now: Date.now() + 2 * dayMs })
  assert.equal(await visit(short.key, "whoami"), "unauthenticated")
  assert.ok(typeof (await visit(long.key, "whoami")) === "object")
})

test("createApiKey refuses to issue keys the app wouldn't accept", async (t) => {
  for (const strategies of [
    [session()],
    [session(), bearer({ verify: () => null })],
  ]) {
    const { manage } = await start(t, { strategies })
    await assert.rejects(
      manage.createApiKey({ name: "CI" }),
      failsWith("API_KEYS_DISABLED")
    )
  }
})

test("a custom verify can say the caller is a service", async (t) => {
  const { call, visit } = await start(t, {
    strategies: [
      session(),
      bearer({
        verify: (token) =>
          token === "machine" ? { id: "billing", principal: "service" } : null,
      }),
    ],
  })
  const seen = await visit("machine", "whoami")
  assert.ok(typeof seen === "object")
  assert.equal(seen.kind, "service")
  const response = await call("/session", {
    headers: { authorization: "Bearer machine" },
  })
  assert.equal(response.body.error.code, "SIGN_IN_REQUIRED")
})

test("only someone with a user's permissions can remove them", async (t) => {
  const { app, call, manage } = await start(t)
  const signUp = async (name: string) => {
    const body = { email: `${name}@example.test`, password: "correct horse" }
    const { data } = (await call("/sign-up", { method: "POST", body })).body
    return data.user.id as string
  }
  const remover = await signUp("remover")
  const member = await signUp("member")
  const { data: role } = await manage.createRole({ name: "remover" })
  await manage.setRolePermissions({
    id: role.id,
    permissions: ["auth:users.remove"],
  })
  await manage.assignRole({ userId: remover, roleId: role.id })
  const second = await signUp("second-admin")
  await manage.assignRole({
    userId: second,
    roleId: "rol_system_admin-built-in",
  })

  const { users } = app.api(auth).as({ id: remover })
  // A second admin exists, so this isn't the rule that keeps the last one.
  await assert.rejects(users.remove({ id: second }), failsWith("FORBIDDEN"))
  await users.remove({ id: member })
  const owner = await call("/sign-in", { method: "POST", body: admin })
  await app
    .api(auth)
    .as({ id: owner.body.data.user.id })
    .users.remove({ id: second })
})
