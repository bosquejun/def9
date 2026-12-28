import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import billing from "@def9/billing"
import { bind, on } from "@def9/core"
import organizations from "@def9/organizations"

import { startBilling, type BillingApp } from "./support/app.ts"

const month = (plan: string) => ({ plan, interval: "month" })

async function createOrg(app: BillingApp, as: string, name: string) {
  const { body } = await app.post("/organizations", { name }, { as })
  return body.data.id as string
}

/** An organization with an owner, someone who does its billing, and a viewer. */
async function startTeam(t: TestContext) {
  const app = await startBilling(t, {
    teams: true,
    listeners: [
      on(organizations.contract.events.organizationRemoved, {
        name: "cancelRemovedOrganization",
        run: async ({ id }, { api }) => {
          await api(billing).cancelCustomer({ id, when: "now" })
        },
      }),
    ],
  })
  const owner = await app.signUp("Owner")
  const org = await createOrg(app, owner, "Acme")

  async function join(name: string, permissions: string[]) {
    const { body: role } = await app.post(
      "/auth/roles",
      { name },
      { as: owner, org }
    )
    await app.call(`/auth/roles/permissions/${role.data.id}`, {
      method: "PUT",
      body: { permissions },
      as: owner,
      org,
    })
    const { body: invite } = await app.post(
      "/organizations/current/invites",
      { roleId: role.data.id },
      { as: owner, org }
    )
    const as = await app.signUp(name)
    const joined = await app.post(
      "/organizations/invites/accept",
      { token: invite.data.token },
      { as }
    )
    assert.equal(joined.status, 200)
    return as
  }
  return {
    ...app,
    owner,
    org,
    biller: await join("Biller", ["billing:subscription.manage"]),
    viewer: await join("Viewer", []),
  }
}

test("an organization has one subscription, which everyone in it can see", async (t) => {
  const team = await startTeam(t)
  const { owner, viewer, biller, org } = team
  await team.subscribe({ as: biller, org })
  const [customer] = team.stripe.store.customers.values()
  // An organization isn't called after the person who happened to pay.
  assert.equal(customer.name, null)
  assert.equal(customer.email, "biller@example.test")

  for (const as of [owner, viewer, biller]) {
    const account = await team.account({ as, org })
    assert.deepEqual(account.customer, { id: org, type: "organization" })
    assert.equal(account.plan.id, "pro")
    assert.equal(account.canManage, as !== viewer)
  }
  // Everyone learns that the plan is at risk, but only who can pay sees the bill.
  const [subscription] = team.stripe.store.subscriptions.keys()
  const invoice = team.stripe.store.failPayment(subscription)
  await team.deliver()
  for (const as of [owner, viewer, biller]) {
    const late = await team.account({ as, org })
    assert.equal(late.subscription.status, "past_due")
    assert.equal(
      late.payment?.invoiceId,
      as === viewer ? undefined : invoice.id
    )
  }
  team.stripe.store.retryPayment(invoice.id, true)
  await team.deliver()

  // Another organization of the same person has its own.
  const other = await createOrg(team, owner, "Beta")
  assert.equal((await team.account({ as: owner, org: other })).plan.id, "free")
  await team.subscribe({ as: owner, org: other }, month("team"))
  assert.equal((await team.account({ as: owner, org: other })).plan.id, "team")
  assert.equal((await team.account({ as: owner, org })).plan.id, "pro")
})

test("only people with the permission can spend, cancel or see invoices", async (t) => {
  const team = await startTeam(t)
  const { viewer, owner, org } = team
  await team.subscribe({ as: owner, org })
  const [invoice] = team.stripe.store.invoices.values()
  const asked = team.stripe.requests.length
  const as = { as: viewer, org }
  const answers = await Promise.all([
    team.checkout(as),
    team.post("/billing/subscription/change", month("team"), as),
    team.post("/billing/subscription/cancel", {}, as),
    team.post("/billing/subscription/resume", {}, as),
    team.post("/billing/portal", {}, as),
    team.post("/billing/account/refresh", {}, as),
    team.call("/billing/invoices", as),
    team.call(`/billing/invoices/${invoice.id}`, as),
  ])
  for (const { status, body } of answers) {
    assert.equal(status, 403)
    assert.equal(body.error.code, "MANAGE_REQUIRED")
  }
  assert.equal(team.stripe.requests.length, asked)
})

test("nobody reaches another organization's billing", async (t) => {
  const team = await startTeam(t)
  const { owner, org } = team
  await team.subscribe({ as: owner, org })
  const [invoice] = team.stripe.store.invoices.values()
  const stranger = await team.signUp("Stranger")
  const theirs = await createOrg(team, stranger, "Elsewhere")
  // They manage billing, but in their own organization.
  assert.equal(
    (await team.account({ as: stranger, org: theirs })).canManage,
    true
  )
  const asked = { as: stranger, org }
  assert.equal((await team.call("/billing/account", asked)).status, 404)
  assert.equal(
    (await team.post("/billing/subscription/cancel", {}, asked)).status,
    404
  )
  const own = { as: stranger, org: theirs }
  assert.equal(
    (await team.call(`/billing/invoices/${invoice.id}`, own)).status,
    404
  )
  assert.deepEqual((await team.call("/billing/invoices", own)).body.data, [])
  // Owning an organization doesn't make someone an operator of the app.
  for (const path of [
    "/billing/customers",
    `/billing/customers/${org}`,
    "/billing/customer-invoices",
    "/billing/overview",
    "/billing/setup",
    "/billing/events",
  ]) {
    assert.equal((await team.call(path, own)).status, 403, path)
    assert.equal((await team.call(path, asked)).status, 403, path)
  }
  assert.equal(
    (await team.post(`/billing/customers/cancel/${org}`, { when: "now" }, own))
      .status,
    403
  )
})

test("a removed organization stops paying, and can't be paid for later", async (t) => {
  const team = await startTeam(t)
  const { owner, org } = team
  const { id } = await team.subscribe({ as: owner, org })
  const beta = await createOrg(team, owner, "Beta")
  const page = await team.checkout({ as: owner, org: beta })
  for (const removed of [org, beta]) {
    const { status } = await team.call("/organizations/current", {
      method: "DELETE",
      as: owner,
      org: removed,
    })
    assert.equal(status, 200)
  }
  await team.app.jobs.run()
  const { store } = team.stripe
  assert.equal(store.subscriptions.get(id)?.status, "canceled")
  assert.throws(() => store.pay(page.body.data.url), /expired/)
  await team.deliver()
  // Its invoices stay, since a business has to keep them.
  const { body } = await team.call(
    `/billing/customer-invoices?customerId=${org}`,
    { as: team.adminCookie }
  )
  assert.equal(body.data.length, 1)
})

test("an app's first organization pays for itself, not for whoever runs it", async (t) => {
  const team = await startTeam(t)
  const as = team.adminCookie
  const adopted = await team.post(
    "/organizations/default/adopt",
    { name: "First" },
    { as }
  )
  assert.equal(adopted.body.data.id, "default")
  const account = await team.account({ as, org: "default" })
  assert.deepEqual(account.customer, { id: "default", type: "organization" })
})

test("an organization's program works for it, but isn't a customer itself", async (t) => {
  const mint = async (
    app: BillingApp,
    roleId: string,
    caller: { as: string; org?: string }
  ) => {
    const { body } = await app.post(
      "/auth/api-keys",
      { name: "reporter", roleIds: [roleId] },
      caller
    )
    return body.data.key as string
  }
  const alone = await startBilling(t)
  const adminRole = "rol_system_admin-built-in"
  const key = await mint(alone, adminRole, { as: alone.adminCookie })
  for (const answer of [
    await alone.call("/billing/account", { key }),
    await alone.checkout({ key }),
  ]) {
    assert.equal(answer.status, 403)
    assert.equal(answer.body.error.code, "SIGN_IN_REQUIRED")
  }
  assert.equal((await alone.call("/billing/customers", { key })).status, 200)

  const team = await startTeam(t)
  await team.subscribe({ as: team.owner, org: team.org })
  const own = { as: team.owner, org: team.org }
  const account = await team.account({
    key: await mint(team, "rol_tenant_owner-built-in", own),
    org: team.org,
  })
  assert.deepEqual(account.customer, { id: team.org, type: "organization" })
  assert.equal(account.plan.id, "pro")

  // The app's own key works outside organizations only.
  const robot = await mint(team, adminRole, { as: team.adminCookie })
  const inside = await team.call("/billing/account", {
    key: robot,
    org: team.org,
  })
  assert.equal(inside.body.error.code, "TENANT_NOT_FOUND")
  // It sees every customer from outside, like the people who run the app.
  const customers = await team.call("/billing/customers", { key: robot })
  assert.equal(customers.body.data.length, 1)
})

test("built-in returns select the paying organization and recheck access", async (t) => {
  const team = await startTeam(t)
  const { owner, org, viewer } = team
  const page = await team.checkout(
    { as: owner, org },
    {
      ...month("pro"),
      returnTo:
        "https://app.example.test/billing/return?organization=other&checkout_id=bad",
    }
  )
  assert.equal(page.status, 200)
  const [session] = team.stripe.store.sessions.values()
  for (const address of [
    session.request.success_url,
    session.request.cancel_url,
  ]) {
    assert.ok(typeof address === "string")
    const url = new URL(address)
    assert.deepEqual(url.searchParams.getAll("organization"), [org])
    assert.deepEqual(
      url.searchParams.getAll("checkout_id"),
      url.searchParams.get("billing") === "subscribed"
        ? ["{CHECKOUT_SESSION_ID}"]
        : []
    )
  }
  const outsider = await team.signUp("Outsider")
  const before = team.stripe.requests.length
  for (const as of [viewer, outsider]) {
    const response = await team.post(
      "/billing/account/refresh",
      { checkoutId: "cs_test_example" },
      { as, org }
    )
    assert.ok([403, 404].includes(response.status))
    assert.equal(response.body.data, null)
  }
  assert.equal(team.stripe.requests.length, before)
})

test("an owner can't use Acme's paid session to confirm a different workspace", async (t) => {
  const team = await startBilling(t, {
    teams: true,
    bindings: [
      bind(billing.contract.gaps.resolveCustomer, async (_input, { api }) => ({
        name: (await api(organizations).getOrganization({})).data.name,
        email: null,
      })),
    ],
  })
  const as = await team.signUp("Owner")
  const acme = await createOrg(team, as, "Acme")
  const beta = await createOrg(team, as, "Beta")
  await team.subscribe({ as, org: acme })
  await team.subscribe({ as, org: beta })
  const [checkoutId] = team.stripe.store.sessions.keys()
  const refresh = (org: string) =>
    team.post("/billing/account/refresh", { checkoutId }, { as, org })
  const correct = await refresh(acme)
  assert.equal(correct.body.data?.checkoutResult, "paid")
  assert.equal(correct.body.data.organizationName, "Acme")
  const wrong = await refresh(beta)
  assert.equal(wrong.body.data?.checkoutResult, "unverified")
  assert.equal(wrong.body.data.organizationName, undefined)
})
