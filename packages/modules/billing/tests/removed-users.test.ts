import assert from "node:assert/strict"
import { test } from "node:test"

import auth from "@def9/auth"
import billing from "@def9/billing"
import { on } from "@def9/core"

import { startBilling } from "./support/app.ts"

const cancelRemovedUser = on(auth.contract.events.userRemoved, {
  name: "cancelRemovedUser",
  run: async ({ id }, { api }) => {
    await api(billing).cancelCustomer({ id, when: "now" })
  },
})

type App = Awaited<ReturnType<typeof startBilling>>

async function userId(app: App, name: string) {
  const { data } = await app.app
    .api(auth)
    .asSystem("test")
    .users.list({ search: `${name}@example.test` })
  assert.equal(data.length, 1)
  return data[0].id
}

const failedJobs = (app: App) =>
  app.logs.filter(({ level }) => level === "error")

test("removing someone ends the subscription they paid for, and no other", async (t) => {
  const app = await startBilling(t, { listeners: [cancelRemovedUser] })
  const [ada, bob] = [await app.signUp("Ada"), await app.signUp("Bob")]
  await app.signUp("Cy")
  const { id: hers } = await app.subscribe({ as: ada })
  const { id: his } = await app.subscribe({ as: bob })
  const system = app.app.api(auth).asSystem("test")

  const id = await userId(app, "ada")
  assert.equal((await app.account({ as: ada })).customer.id, id)
  await system.users.remove({ id })
  await app.app.jobs.run()
  const { subscriptions } = app.stripe.store
  assert.equal(subscriptions.get(hers)?.status, "canceled")
  assert.equal(subscriptions.get(his)?.status, "active")

  // Someone who never paid isn't a customer, so there's nothing to end.
  const asked = app.stripe.requests.length
  await system.users.remove({ id: await userId(app, "cy") })
  await app.app.jobs.run()
  assert.equal(app.stripe.requests.length, asked)
  assert.deepEqual(failedJobs(app), [])
})

test("an organization keeps its subscription when the person who paid is removed", async (t) => {
  const app = await startBilling(t, {
    teams: true,
    listeners: [cancelRemovedUser],
  })
  const [owner, payer] = [await app.signUp("Owner"), await app.signUp("Payer")]
  const { body } = await app.post(
    "/organizations",
    { name: "Acme" },
    { as: owner }
  )
  const org: string = body.data.id
  const { body: invite } = await app.post(
    "/organizations/current/invites",
    { roleId: "rol_tenant_owner-built-in" },
    { as: owner, org }
  )
  const joined = await app.post(
    "/organizations/invites/accept",
    { token: invite.data.token },
    { as: payer }
  )
  assert.equal(joined.status, 200)
  const { id } = await app.subscribe({ as: payer, org })

  await app.app
    .api(auth)
    .asSystem("test")
    .users.remove({ id: await userId(app, "payer") })
  await app.app.jobs.run()
  assert.equal(app.stripe.store.subscriptions.get(id)?.status, "active")
  assert.equal((await app.account({ as: owner, org })).plan.id, "pro")
  assert.deepEqual(failedJobs(app), [])
})
