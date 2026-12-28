// Someone without an account who gets an invite, in an app where sign-up is off.
import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"

import { github, google } from "@def9/auth"
import { startSignInProviders } from "@def9/test-support"

import { startApp } from "./support/app.ts"
import { ownerRole } from "./support/team.ts"

const returnTo = "https://example.test/return"

async function startClosed(t: TestContext) {
  const providers = await startSignInProviders()
  providers.returnAddresses.add(returnTo)
  const app = await startApp({}, [], undefined, {
    signUp: false,
    signInWith: [
      google(providers.options("google")),
      github(providers.options("github")),
    ],
  })
  t.after(async () => {
    await app.close()
    await providers.close()
  })
  const { call, adminCookie } = app
  const created = await call("/organizations/all", {
    method: "POST",
    body: { name: "Harbor" },
    as: adminCookie,
  })
  const { organization, ownerInvite } = created.body.data
  const org: string = organization.id

  const signUp = async (email: string, invite?: string) => {
    const response = await call("/auth/sign-up", {
      method: "POST",
      body: {
        email,
        password: "a long password",
        name: "New",
        ...(invite && { invite }),
      },
    })
    return { ...response, code: response.body.error?.code }
  }
  const accept = (as: string, token: string) =>
    call("/organizations/invites/accept", {
      method: "POST",
      body: { token },
      as,
    })
  /** Goes to Google and back, bringing an invite or none. */
  async function withGoogle(email: string, invite?: string) {
    const start = await call("/auth/provider-sign-in", {
      method: "POST",
      body: { provider: "google", returnTo },
    })
    const { url } = start.body.data
    // The provider must not learn the invite.
    if (invite) assert.ok(!url.includes(invite))
    const account = providers.addAccount("google", { email })
    const back = await providers.agree("google", url, account)
    const response = await call("/auth/provider-sign-in/finish", {
      method: "POST",
      body: { ...back, ...(invite && { invite }) },
      as: start.cookie,
    })
    return { ...response, code: response.body.error?.code }
  }
  const users = async () => {
    const { body } = await call("/users", { as: adminCookie })
    return body.data.length as number
  }
  return {
    ...app,
    org,
    token: ownerInvite.token as string,
    signUp,
    accept,
    withGoogle,
    users,
  }
}

test("a first owner without an account signs up with their invite", async (t) => {
  const app = await startClosed(t)
  const status = await app.call("/auth/sign-up")
  assert.deepEqual(status.body.data, { open: false })
  assert.equal((await app.signUp("a@example.test")).code, "SIGN_UP_DISABLED")
  const guessed = await app.signUp("a@example.test", "made-up")
  assert.equal(guessed.code, "SIGN_UP_DISABLED")

  const owner = await app.signUp("owner@example.test", app.token)
  assert.equal(owner.status, 200)
  // The invite still joins, and then lets nobody else in.
  const joined = await app.accept(owner.cookie!, app.token)
  assert.equal(joined.body.data.roleId, ownerRole)
  const late = await app.signUp("late@example.test", app.token)
  assert.equal(late.code, "SIGN_UP_DISABLED")

  // They can invite someone else the same way.
  const invite = await app.call("/organizations/current/invites", {
    method: "POST",
    body: { roleId: ownerRole },
    as: owner.cookie,
    org: app.org,
  })
  const { token } = invite.body.data
  assert.equal((await app.signUp("two@example.test", token)).status, 200)
})

test("one invite lets one person in, however many try", async (t) => {
  const app = await startClosed(t)
  const before = await app.users()
  // A password that's refused, or a taken address, doesn't use it up.
  const weak = await app.call("/auth/sign-up", {
    method: "POST",
    body: { email: "x@example.test", password: "short", invite: app.token },
  })
  assert.equal(weak.body.error.code, "WEAK_PASSWORD")
  const taken = await app.signUp("admin@example.test", app.token)
  assert.equal(taken.code, "EMAIL_TAKEN")

  const tries = await Promise.all(
    Array.from({ length: 6 }, (_, index) =>
      app.signUp(`person-${index}@example.test`, app.token)
    )
  )
  const codes = tries.map(({ status, code }) => code ?? status)
  assert.equal(codes.filter((code) => code === 200).length, 1)
  assert.equal(codes.filter((code) => code === "SIGN_UP_DISABLED").length, 5)
  assert.equal(await app.users(), before + 1)
  const other = await app.withGoogle("other@example.test", app.token)
  assert.equal(other.code, "SIGN_UP_DISABLED")
})

test("an invite works with Google too, and only needs to the first time", async (t) => {
  const app = await startClosed(t)
  const refused = await app.withGoogle("maya@example.test")
  assert.equal(refused.code, "SIGN_UP_DISABLED")
  const maya = await app.withGoogle("maya@example.test", app.token)
  assert.equal(maya.status, 200)
  assert.equal((await app.accept(maya.cookie!, app.token)).status, 200)
})

test("an invite that stopped working lets nobody in", async (t) => {
  const app = await startClosed(t)
  const renewed = await app.call(
    `/organizations/all/owner-invites/${app.org}`,
    { method: "POST", body: {}, as: app.adminCookie }
  )
  assert.equal(renewed.status, 200)
  const replaced = await app.signUp("old@example.test", app.token)
  assert.equal(replaced.code, "SIGN_UP_DISABLED")

  const { token } = renewed.body.data
  const removed = await app.call(`/organizations/all/${app.org}`, {
    method: "DELETE",
    as: app.adminCookie,
  })
  assert.equal(removed.status, 200)
  const gone = await app.signUp("gone@example.test", token)
  assert.equal(gone.code, "SIGN_UP_DISABLED")
})

test("an invite whose maker lost the right to it lets nobody in", async (t) => {
  const app = await startClosed(t)
  const owner = await app.signUp("owner@example.test", app.token)
  const as = owner.cookie!
  await app.accept(as, app.token)
  const invite = async (who: string) => {
    const made = await app.call("/organizations/current/invites", {
      method: "POST",
      body: { roleId: ownerRole },
      as: who,
      org: app.org,
    })
    return made.body.data.token as string
  }
  const first = await invite(as)
  const second = await app.signUp("second@example.test", first)
  await app.accept(second.cookie!, first)
  const left = await invite(second.cookie!)
  const { body } = await app.call("/auth/session", { as: second.cookie })
  const path = `/organizations/current/members/${body.data.user.id}`
  await app.call(path, { method: "DELETE", as, org: app.org })
  const late = await app.signUp("late@example.test", left)
  assert.equal(late.code, "SIGN_UP_DISABLED")

  // Nor does one from someone whose account is gone.
  const third = await app.signUp("third@example.test", await invite(as))
  const joining = await invite(as)
  await app.accept(third.cookie!, joining)
  const orphaned = await invite(third.cookie!)
  const session = await app.call("/auth/session", { as: third.cookie })
  const gone = await app.call(`/users/${session.body.data.user.id}`, {
    method: "DELETE",
    as: app.adminCookie,
  })
  assert.equal(gone.status, 200)
  const last = await app.signUp("last@example.test", orphaned)
  assert.equal(last.code, "SIGN_UP_DISABLED")
})
