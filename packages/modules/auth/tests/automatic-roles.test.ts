import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { bearer, session, type AuthOptions } from "@def9/auth"
import {
  defineContract,
  defineModule,
  definePermissions,
  query,
} from "@def9/core"
import { defineHandlers } from "@def9/core/server"
import { testDatabase, testDb } from "@def9/test-support"
import { z } from "zod"

import { permissionsFor, sortRoles } from "../dist/admin/roles/access.js"
import { startApp } from "./support/app.ts"

const publicRole = "rol_for_everyone-built-in"
const authenticatedRole = "rol_all_accounts-built-in"
const password = "member password"

/** A module with one permission that visitors may have, and one they may not. */
function wall(marked = true) {
  const permissions = definePermissions({
    read: { description: "Read", ...(marked && { visitors: true as const }) },
    write: { description: "Write" },
  })
  const operation = {
    input: z.object({}),
    output: z.object({ id: z.string().nullable() }),
  }
  const module = defineModule({
    id: "wall",
    contract: defineContract({
      permissions,
      operations: {
        read: query({ ...operation, auth: permissions.read }),
        write: query({ ...operation, auth: permissions.write }),
      },
    }),
    server: async (): Promise<{ default: unknown }> => ({
      default: defineHandlers(module, {
        read: ({ authUser }) => ({ id: authUser?.id ?? null }),
        write: ({ authUser }) => ({ id: authUser.id }),
      }),
    }),
  })
  return module
}

async function start(
  options: Partial<AuthOptions> = {},
  { directory, marked }: { directory?: string; marked?: boolean } = {}
) {
  const server = await startApp(auth(options), directory, {
    modules: [wall(marked)],
  })
  const { app, call } = server
  const manage = app.api(auth).asSystem("test")
  const as =
    (headers: Record<string, string> = {}) =>
    async (name: "read" | "write") =>
      (
        await app.modules[1].invoke(
          name,
          {},
          { credentials: { secure: true, ...headers } }
        )
      ).kind
  return {
    ...server,
    manage,
    as,
    grant: (id: string, permissions: string[]) =>
      manage.setRolePermissions({ id, permissions }),
    async signUp(email: string) {
      const response = await call("/sign-up", {
        method: "POST",
        body: { email, password },
      })
      assert.equal(response.status, 200)
      return {
        id: response.body.data.user.id as string,
        roles: response.body.data.roles as string[],
        cookie: response.cookie?.split(";")[0] ?? "",
      }
    },
  }
}

const withDirectory = async (run: (directory: string) => Promise<void>) => {
  const directory = mkdtempSync(join(tmpdir(), "def9-automatic-roles-"))
  try {
    await run(directory)
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
}

test("an upgraded app keeps its own roles of the same names", () =>
  withDirectory(async (directory) => {
    const before = await start({}, { directory })
    const ada = await before.signUp("ada@example.test")
    await before.close()

    // Puts the roles back as they were before the built-in ones existed.
    const connection = await testDatabase({ directory }).open()
    try {
      await testDb<{ auth__roles: { id: string } }>(connection)
        .deleteFrom("auth__roles")
        .where("id", "in", [publicRole, authenticatedRole])
        .execute()
      const now = new Date().toISOString()
      const role = { createdAt: now, updatedAt: now, tenantId: "" }
      const db = testDb<{
        auth__roles: typeof role & { id: string; name: string }
        auth__user_roles: {
          id: string
          userId: string
          roleId: string
          createdAt: string
        }
      }>(connection)
      const own = [
        { ...role, id: "rol_aaaaaaaaaaaaaaaaaaaaa", name: "public" },
        { ...role, id: "rol_bbbbbbbbbbbbbbbbbbbbb", name: "authenticated" },
      ]
      await db.insertInto("auth__roles").values(own).execute()
      await db
        .insertInto("auth__user_roles")
        .values({
          id: `${ada.id}:${own[0].id}`,
          userId: ada.id,
          roleId: own[0].id,
          createdAt: now,
        })
        .execute()
    } finally {
      await connection.close()
    }

    // Twice, since the names have to survive a restart.
    for (let run = 0; run < 2; run++) {
      const after = await start({}, { directory })
      try {
        const { data: all } = await after.manage.roles.list({ limit: 100 })
        assert.deepEqual(all.map(({ name }) => name).sort(), [
          "Authenticated (built in)",
          "Public (built in)",
          "authenticated",
          "public",
          "system_admin",
        ])
        const { data: held } = await after.manage.listUserRoles({ id: ada.id })
        assert.deepEqual(held.map(({ name }) => name).sort(), [
          "Authenticated (built in)",
          "public",
        ])
      } finally {
        await after.close()
      }
    }
  }))

test("a grant stops counting once the module takes its mark away", () =>
  withDirectory(async (directory) => {
    const before = await start({}, { directory })
    await before.grant(publicRole, ["wall:read"])
    assert.equal(await before.as()("read"), "success")
    await before.close()

    const after = await start({}, { directory, marked: false })
    try {
      assert.equal(await after.as()("read"), "unauthenticated")
      const ada = await after.signUp("ada@example.test")
      assert.equal(await after.as({ cookie: ada.cookie })("read"), "forbidden")
    } finally {
      await after.close()
    }
  }))

test("someone acts on an account whatever everyone has, but not on more", async () => {
  const server = await start({ strategies: [session(), bearer()] })
  try {
    const { manage } = server
    await server.grant(authenticatedRole, ["wall:write"])
    const { data: remover } = await manage.createRole({ name: "remover" })
    await server.grant(remover.id, ["auth:users.remove"])
    const { data: writer } = await manage.createRole({ name: "writer" })
    await server.grant(writer.id, ["wall:write"])
    const { data: key } = await manage.createApiKey({
      name: "robot",
      roleIds: [remover.id],
    })
    const headers = { authorization: `Bearer ${key.key}` }
    const remove = async (id: string) =>
      (await server.call(`/users/${id}`, { method: "DELETE", headers })).status

    const ada = await server.signUp("ada@example.test")
    assert.equal(await remove(ada.id), 200)
    // The key doesn't have the role, so it lacks what this one was given.
    const eve = await server.signUp("eve@example.test")
    await manage.assignRole({ userId: eve.id, roleId: writer.id })
    assert.equal(await remove(eve.id), 403)
  } finally {
    await server.close()
  }
})

test("people from another service have the role, and its programs don't", async () => {
  const server = await start({
    strategies: [
      session(),
      bearer({
        verify: (token) => ({
          id: token,
          principal: token === "robot" ? "service" : "user",
        }),
      }),
    ],
  })
  try {
    await server.grant(authenticatedRole, ["wall:write"])
    const person = { authorization: "Bearer person" }
    const robot = { authorization: "Bearer robot" }
    assert.equal(await server.as(person)("write"), "success")
    assert.equal(await server.as(robot)("write"), "forbidden")
    // Def9 stores no account for either.
    for (const headers of [person, robot]) {
      const { status, body } = await server.call("/users/me", { headers })
      assert.deepEqual([status, body.error.code], [403, "SIGN_IN_REQUIRED"])
    }
  } finally {
    await server.close()
  }
})

test("an app that answers permission checks itself has no use for the roles", async () => {
  const server = await start({ hasPermission: (id) => id === "system" })
  try {
    await server.grant(publicRole, ["wall:read"])
    assert.equal(await server.as()("read"), "unauthenticated")
    const ada = await server.signUp("ada@example.test")
    const cookie = { cookie: ada.cookie }
    assert.equal(await server.as(cookie)("read"), "forbidden")
  } finally {
    await server.close()
  }
})

test("the role screens offer only what each role can grant", () => {
  const installed = [
    { name: "admin:access", description: "Open the admin" },
    { name: "auth:users.list", description: "List users" },
    { name: "wall:read", description: "Read", visitors: true as const },
    { name: "wall:write", description: "Write" },
  ]
  const names = (id: string, granted?: string[]) =>
    permissionsFor(id, installed, granted).map(({ name }) => name)
  assert.deepEqual(names(publicRole), ["wall:read"])
  assert.deepEqual(names(authenticatedRole), ["wall:read", "wall:write"])
  assert.equal(names("rol_other").length, 4)
  // A grant from before a mark was removed can still be taken away.
  assert.deepEqual(names(publicRole, ["wall:write"]), [
    "wall:read",
    "wall:write",
  ])

  const role = (id: string, name: string) => ({ id, name, createdAt: "" })
  assert.deepEqual(
    sortRoles([
      role("rol_b", "beta"),
      role(publicRole, "public"),
      role("rol_a", "alpha"),
      role(authenticatedRole, "authenticated"),
      role("rol_system_admin-built-in", "system_admin"),
    ]).map(({ name }) => name),
    ["system_admin", "authenticated", "public", "alpha", "beta"]
  )
})
