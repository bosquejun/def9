import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"
import { Def9Error } from "@def9/core"

import { startApp } from "./support/app.ts"

const failsWith = (code: string) => (failure: unknown) =>
  failure instanceof Def9Error && failure.code === code

test("a role lists the users who hold it, a page at a time", async () => {
  const server = await startApp(auth())
  try {
    const manage = server.app.api(auth).asSystem("test")
    const people = []
    for (const email of ["ada@example.test", "grace@example.test"]) {
      const response = await server.call("/sign-up", {
        method: "POST",
        body: { email, password: "member password" },
      })
      assert.equal(response.status, 200)
      people.push(response.body.data.user as { id: string; email: string })
    }
    const { data: editor } = await manage.createRole({ name: "editor" })
    const members = (input: { limit?: number; cursor?: string } = {}) =>
      manage.listRoleMembers({ id: editor.id, ...input })

    assert.deepEqual((await members()).data, [])
    for (const { id } of people) {
      await manage.assignRole({ userId: id, roleId: editor.id })
    }

    const all = await members()
    assert.deepEqual(
      all.data.map(({ email }) => email).sort(),
      people.map(({ email }) => email)
    )
    for (const member of all.data) {
      assert.equal(member.name, null)
      assert.ok(!Number.isNaN(Date.parse(member.assignedAt)))
      assert.ok(!("passwordHash" in member))
    }

    const first = await members({ limit: 1 })
    assert.equal(first.data.length, 1)
    assert.equal(first.meta.pagination.hasMore, true)
    const cursor = first.meta.pagination.nextCursor ?? undefined
    const second = await members({ limit: 1, cursor })
    assert.notEqual(second.data[0]?.id, first.data[0]?.id)

    await manage.removeRole({ userId: people[0].id, roleId: editor.id })
    assert.deepEqual(
      (await members()).data.map(({ id }) => id),
      [people[1].id]
    )

    await assert.rejects(
      manage.listRoleMembers({ id: "rol_missing" }),
      failsWith("ROLE_NOT_FOUND")
    )
  } finally {
    await server.close()
  }
})
