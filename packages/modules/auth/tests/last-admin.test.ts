import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"

import { startApp } from "./support/app.ts"

const adminRole = "rol_system_admin-built-in"

for (const action of ["removing", "demoting"] as const) {
  test(`${action} every system admin at once leaves one`, async () => {
    const server = await startApp(auth())
    try {
      const manage = server.app.api(auth).asSystem("test")
      for (const name of ["ada", "bob"]) {
        const body = {
          email: `${name}@example.test`,
          password: "correct horse",
        }
        const { data } = (
          await server.call("/sign-up", { method: "POST", body })
        ).body
        await manage.assignRole({ userId: data.user.id, roleId: adminRole })
      }
      const { data: users } = await manage.users.list()
      assert.equal(users.length, 3)
      // Calls in one process interleave at every step, unlike HTTP requests.
      await Promise.allSettled(
        users.map(({ id }) =>
          action === "removing"
            ? manage.users.remove({ id })
            : manage.removeRole({ userId: id, roleId: adminRole })
        )
      )
      const { data: left } = await manage.users.list()
      const roles = await Promise.all(
        left.map(({ id }) => manage.listUserRoles({ id }))
      )
      const admins = roles.filter(({ data }) =>
        data.some(({ id }) => id === adminRole)
      )
      assert.ok(admins.length >= 1, "no system admin is left")
    } finally {
      await server.close()
    }
  })
}
