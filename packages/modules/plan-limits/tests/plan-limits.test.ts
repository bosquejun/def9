import assert from "node:assert/strict"
import { test } from "node:test"

import planLimits from "@def9/plan-limits"

import { startApp } from "./support/app.ts"

test("members and open invites fill the plan together", async (t) => {
  const { createTeam, signUp, accept } = await startApp(t, { members: 2 })
  const team = await createTeam("acme")

  const first = await team.invite()
  assert.equal(first.status, 200)
  const refused = await team.invite()
  assert.equal(refused.status, 403)
  assert.equal(refused.body.error.code, "EXTENSION_REFUSED")
  assert.equal(
    refused.body.error.message,
    "Your plan allows 2 members, and open invites count too."
  )
  assert.deepEqual(refused.body.error.details, {
    extension: "plan-limits.memberLimit",
  })
  assert.equal(await team.openInvites(), 1)

  // Taking an invite back makes room again, and using one doesn't.
  assert.equal((await team.revoke(first.body.data.id)).status, 200)
  const second = await team.invite()
  assert.equal(second.status, 200)
  const joined = await accept(second.body.data.token, await signUp("ada"))
  assert.equal(joined.status, 200)
  assert.equal((await team.invite()).status, 403)

  // Another organization has room of its own.
  assert.equal((await (await createTeam("globex")).invite()).status, 200)
})

test("a plan without a limit takes any number of members", async (t) => {
  const { createTeam } = await startApp(t, { members: null })
  const team = await createTeam("acme")
  for (let count = 0; count < 5; count++) {
    assert.equal((await team.invite()).status, 200)
  }
})

test("an app names its own limit and writes its own message", async (t) => {
  const { createTeam } = await startApp(
    t,
    { seats: 1, members: null },
    {
      limit: "seats",
      message: ({ limit }) => `You have ${limit} seat. Upgrade to add more.`,
    }
  )
  const { status, body } = await (await createTeam("acme")).invite()
  assert.equal(status, 403)
  assert.equal(body.error.message, "You have 1 seat. Upgrade to add more.")
})

test("a limit of one reads as one member", async (t) => {
  const { createTeam } = await startApp(t, { members: 1 })
  const { body } = await (await createTeam("acme")).invite()
  assert.match(body.error.message, /^Your plan allows 1 member, /)
})

test("a limit no plan has refuses every invite, and the log says what to add", async (t) => {
  const { createTeam, logs } = await startApp(t, { projects: 3 })
  const team = await createTeam("acme")
  const { status, body } = await team.invite()
  assert.deepEqual([status, body.error.code], [500, "EXTENSION_FAILED"])
  assert.equal(await team.openInvites(), 0)
  assert.ok(
    logs.some(({ fields }) =>
      String(fields?.err instanceof Error && fields.err.message).includes(
        "No billing plan has a limit named members"
      )
    )
  )
})

test("options are checked when the app installs it", () => {
  assert.throws(() => planLimits({ limit: "" }))
  assert.throws(
    // @ts-expect-error A message has to be a function.
    () => planLimits({ message: "Full" }),
    /Expected a function that returns the message/
  )
})
