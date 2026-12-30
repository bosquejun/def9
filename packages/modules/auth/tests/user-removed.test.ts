import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"
import { on } from "@def9/core"

import { startApp } from "./support/app.ts"

/** An app that notes whom it hears about, and whether they were gone by then. */
async function startListening() {
  const heard: { id: string; gone: boolean }[] = []
  const server = await startApp(auth(), undefined, {
    listeners: [
      on(auth.contract.events.userRemoved, {
        name: "noteRemoval",
        run: async ({ id }, { api }) => {
          const { data } = await api(auth).users.getMany({ ids: [id] })
          heard.push({ id, gone: data.length === 0 })
        },
      }),
    ],
  })
  return { server, heard, manage: server.app.api(auth).asSystem("test") }
}

test("the app hears once that a user is gone", async () => {
  const { server, heard, manage } = await startListening()
  try {
    const { data } = (
      await server.call("/sign-up", {
        method: "POST",
        body: { email: "ada@example.test", password: "correct horse" },
      })
    ).body
    const { id } = data.user
    // Of two admins who remove someone at once, one gets to tell about it.
    const results = await Promise.allSettled([
      manage.users.remove({ id }),
      manage.users.remove({ id }),
    ])
    assert.ok(results.some(({ status }) => status === "fulfilled"))
    await server.app.jobs.run()
    assert.deepEqual(heard, [{ id, gone: true }])
  } finally {
    await server.close()
  }
})

test("a removal that is refused tells nobody", async () => {
  const { server, heard, manage } = await startListening()
  try {
    const { data: users } = await manage.users.list()
    assert.equal(users.length, 1)
    // The last system admin can't be removed.
    await assert.rejects(manage.users.remove({ id: users[0].id }), {
      code: "FORBIDDEN",
    })
    await server.app.jobs.run()
    assert.deepEqual(heard, [])
    assert.equal((await manage.users.list()).data.length, 1)
  } finally {
    await server.close()
  }
})
