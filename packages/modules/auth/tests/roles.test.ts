import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth from "@def9/auth"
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

const failsWith = (code: string) => (failure: unknown) =>
  failure instanceof Def9Error && failure.code === code
const systemAdminId = "rol_system_admin-built-in"

/** A module with one protected operation, declaring the given permissions. */
function reports(...names: string[]) {
  const permissions = definePermissions({
    read: { description: "Read reports" },
    ...Object.fromEntries(
      names.map((name) => [name, { description: `${name} reports` }])
    ),
  })
  const module = defineModule({
    id: "report",
    contract: defineContract({
      permissions,
      operations: {
        read: query({
          auth: permissions.read,
          input: z.object({}),
          output: z.object({ id: z.string() }),
        }),
      },
    }),
    server: async (): Promise<unknown> => ({
      default: defineHandlers(module, {
        read: ({ authUser }) => ({ id: authUser.id }),
      }),
    }),
  })
  return module
}

async function signUp(
  { call }: Awaited<ReturnType<typeof startApp>>,
  email: string
) {
  const response = await call("/sign-up", {
    method: "POST",
    body: { email, password: "member password" },
  })
  assert.equal(response.status, 200)
  assert.deepEqual(response.body.data.roles, ["authenticated"])
  return {
    user: response.body.data.user as { id: string },
    headers: { cookie: response.cookie?.split(";")[0] ?? "" },
  }
}

test("roles grant and withdraw permissions for the users who hold them", async () => {
  const report = reports()
  const server = await startApp(auth(), undefined, { modules: [report] })
  try {
    const { app } = server
    const manage = app.api(auth).asSystem("test")
    const member = await signUp(server, "member@example.test")
    const read = () => app.api(report).as(member.user).read()
    await assert.rejects(read(), failsWith("FORBIDDEN"))

    const { data: reader } = await manage.createRole({ name: "reader" })
    await assert.rejects(
      manage.createRole({ name: "reader" }),
      failsWith("ROLE_NAME_TAKEN")
    )
    await manage.setRolePermissions({
      id: reader.id,
      permissions: ["report:read"],
    })
    const assignment = { userId: member.user.id, roleId: reader.id }
    await manage.assignRole(assignment)
    await manage.assignRole(assignment)
    assert.equal((await read()).data.id, member.user.id)
    const session = await server.call("/session", { headers: member.headers })
    assert.deepEqual(session.body.data.roles, ["authenticated", "reader"])
    assert.deepEqual(
      (await manage.listUserRoles({ id: member.user.id })).data.map(
        ({ name }) => name
      ),
      ["authenticated", "reader"]
    )

    // A grant covers one permission, so managing roles stays off limits.
    const denied = await server.call("/roles", { headers: member.headers })
    assert.equal(denied.status, 403)
    assert.equal((await server.call("/roles")).status, 401)
    const { cookie } = await server.call("/sign-in", {
      method: "POST",
      body: admin,
    })
    const created = await server.call("/roles", {
      method: "POST",
      headers: { cookie: cookie ?? "" },
      body: { name: "editor" },
    })
    assert.equal(created.status, 201)
    assert.equal(created.location, `/api/v1/auth/roles/${created.body.data.id}`)

    await manage.setRolePermissions({ id: reader.id, permissions: [] })
    await assert.rejects(read(), failsWith("FORBIDDEN"))
    await manage.setRolePermissions({
      id: reader.id,
      permissions: ["report:read"],
    })
    await manage.removeRole(assignment)
    await assert.rejects(read(), failsWith("FORBIDDEN"))

    // Removing a role removes its assignments with it.
    await manage.assignRole(assignment)
    await manage.roles.remove({ id: reader.id })
    await assert.rejects(read(), failsWith("FORBIDDEN"))
    assert.deepEqual(
      (await manage.listUserRoles({ id: member.user.id })).data.map(
        ({ name }) => name
      ),
      ["authenticated"]
    )
  } finally {
    await server.close()
  }
})

test("role operations validate names, IDs, and permissions", async () => {
  const server = await startApp(auth())
  try {
    const manage = server.app.api(auth).asSystem("test")
    const { data: role } = await manage.createRole({ name: "editor" })
    const renamed = await manage.renameRole({ id: role.id, name: "writer" })
    assert.equal(renamed.data.name, "writer")
    await assert.rejects(
      manage.renameRole({ id: role.id, name: "system_admin" }),
      failsWith("ROLE_NAME_TAKEN")
    )
    await assert.rejects(
      manage.renameRole({ id: "missing", name: "x" }),
      failsWith("ROLE_NOT_FOUND")
    )
    await assert.rejects(
      manage.assignRole({ userId: "missing", roleId: role.id }),
      failsWith("USER_NOT_FOUND")
    )
    await assert.rejects(
      manage.setRolePermissions({
        id: role.id,
        permissions: ["auth:users.list", "report:read"],
      }),
      (failure: unknown) => {
        assert.ok(failsWith("UNKNOWN_PERMISSION")(failure))
        assert.deepEqual((failure as Def9Error).details, {
          permissions: ["report:read"],
        })
        return true
      }
    )
    assert.deepEqual(
      (await manage.getRolePermissions({ id: role.id })).data.permissions,
      []
    )
    const { data: permissions } = await manage.listPermissions()
    assert.deepEqual(
      permissions.map(({ name }) => name),
      [
        "auth:users.list",
        "auth:users.get",
        "auth:users.update",
        "auth:users.remove",
        "auth:apiKeys.manage",
        "auth:roles.manage",
      ]
    )
  } finally {
    await server.close()
  }
})

test("system_admin and its last holder are protected", async () => {
  const server = await startApp(auth())
  try {
    const manage = server.app.api(auth).asSystem("test")
    const { data: users } = await manage.users.list()
    const [owner] = users
    assert.equal(owner.email, admin.email)
    const id = systemAdminId
    await assert.rejects(manage.roles.remove({ id }), failsWith("FORBIDDEN"))
    await assert.rejects(
      manage.renameRole({ id, name: "boss" }),
      failsWith("ROLE_PROTECTED")
    )
    await assert.rejects(
      manage.setRolePermissions({ id, permissions: [] }),
      failsWith("ROLE_PROTECTED")
    )
    await assert.rejects(
      manage.removeRole({ userId: owner.id, roleId: id }),
      failsWith("LAST_SYSTEM_ADMIN")
    )
    await assert.rejects(
      manage.users.remove({ id: owner.id }),
      failsWith("FORBIDDEN")
    )

    const second = await signUp(server, "second@example.test")
    await manage.assignRole({ userId: second.user.id, roleId: id })
    const renamed = await server.call(`/users/${owner.id}`, {
      method: "PATCH",
      body: { name: "Owner" },
      headers: second.headers,
    })
    assert.equal(renamed.body.data.name, "Owner")
    assert.equal("passwordHash" in renamed.body.data, false)
    const removed = await server.call(`/users/${owner.id}`, {
      method: "DELETE",
      headers: second.headers,
    })
    assert.equal(removed.status, 200)
    await assert.rejects(
      manage.removeRole({ userId: second.user.id, roleId: id }),
      failsWith("LAST_SYSTEM_ADMIN")
    )
  } finally {
    await server.close()
  }
})

test("startup grants each new permission to system_admin once", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-roles-"))
  const id = systemAdminId
  async function grantsAfter(
    report: ReturnType<typeof reports>,
    change?: (permissions: string[]) => string[]
  ) {
    const server = await startApp(auth(), directory, { modules: [report] })
    try {
      const manage = server.app.api(auth).asSystem("test")
      const { permissions } = (await manage.getRolePermissions({ id })).data
      if (change) {
        await manage.setRolePermissions({
          id,
          permissions: change(permissions),
        })
      }
      return permissions.filter((name) => name.startsWith("report:"))
    } finally {
      await server.close()
    }
  }
  try {
    const withoutRead = (permissions: string[]) =>
      permissions.filter((name) => name !== "report:read")
    assert.deepEqual(await grantsAfter(reports(), withoutRead), ["report:read"])
    // The removed grant stays removed, and only the new permission arrives.
    assert.deepEqual(await grantsAfter(reports("share")), ["report:share"])
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
