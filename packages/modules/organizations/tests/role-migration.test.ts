// Members used to hold the app's own roles. Each organization gets copies.
import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { rewindRoleTenants, testDatabase, testDb } from "@def9/test-support"

import { startApp } from "./support/app.ts"
import { ownerRole } from "./support/team.ts"

type App = Awaited<ReturnType<typeof startApp>>
const members = "organizations:members.manage"

/** An app from before organizations had roles, with two that share one. */
async function startBefore(directory: string) {
  const app = await startApp({}, [], directory)
  const shared = await app.createRole("Manager", [members, "auth:users.list"])
  const { body: session } = await app.call("/auth/session", {
    as: app.adminCookie,
  })
  await app.call("/auth/roles/assignments", {
    method: "POST",
    body: { userId: session.data.user.id, roleId: shared },
    as: app.adminCookie,
  })
  const organizations = []
  for (const name of ["Acme", "Birch"]) {
    const owner = await app.signUp(`${name}@example.test`, name)
    const created = await app.call("/organizations", {
      method: "POST",
      body: { name },
      as: owner,
    })
    const org: string = created.body.data.id
    const invite = async () =>
      (
        await app.call("/organizations/current/invites", {
          method: "POST",
          body: { roleId: ownerRole },
          as: owner,
          org,
        })
      ).body.data.token as string
    const person = await app.signUp(`${name}-m@example.test`, `${name} M`)
    await app.call("/organizations/invites/accept", {
      method: "POST",
      body: { token: await invite() },
      as: person,
    })
    organizations.push({ org, owner, person, name, pending: await invite() })
  }
  await app.stop()
  return { shared, organizations }
}

async function rewind(directory: string, change: (db: any) => Promise<void>) {
  const connection = await testDatabase({ directory }).open()
  try {
    const db: any = testDb<any>(connection)
    await change(db)
    await rewindRoleTenants(connection)
  } finally {
    await connection.close()
  }
}

async function rolesIn(app: App, as: string, org: string) {
  const { body } = await app.call("/auth/roles", { as, org })
  return body.data as { id: string; name: string }[]
}

test("members keep their access with a copy that belongs to their organization", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-role-copies-"))
  try {
    const { shared, organizations } = await startBefore(directory)
    await rewind(directory, async (db) => {
      for (const { name } of organizations)
        await db
          .updateTable("organizations__members")
          .set({ roleId: shared })
          .where("name", "=", `${name} M`)
          .execute()
      await db
        .updateTable("organizations__invites")
        .set({ roleId: shared })
        .where("organizationId", "=", organizations[0].org)
        .execute()
    })

    const app = await startApp({}, [], directory)
    try {
      const copies: string[] = []
      for (const { org, owner, person } of organizations) {
        const roles = await rolesIn(app, owner, org)
        assert.deepEqual(roles.map(({ name }) => name).sort(), [
          "Manager",
          "Owner",
        ])
        const copy = roles.find(({ name }) => name === "Manager")!.id
        copies.push(copy)
        // What did nothing inside an organization isn't shown there.
        const path = `/auth/roles/permissions/${copy}`
        const { body } = await app.call(path, { as: owner, org })
        assert.deepEqual(body.data.permissions, [members])
        const invites = await app.call("/organizations/current/invites", {
          as: person,
          org,
        })
        assert.equal(invites.status, 200)
        const saved = await app.call(path, {
          method: "PUT",
          body: { permissions: [] },
          as: owner,
          org,
        })
        assert.equal(saved.status, 200)
      }
      assert.equal(new Set([shared, ...copies]).size, 3)

      const guest = await app.signUp("guest@example.test", "Guest")
      const joined = await app.call("/organizations/invites/accept", {
        method: "POST",
        body: { token: organizations[0].pending },
        as: guest,
      })
      assert.equal(joined.body.data.roleId, copies[0])

      // The app's own role, and who holds it, are as they were.
      const as = app.adminCookie
      const held = await app.call(`/auth/roles/members/${shared}`, { as })
      assert.equal(held.body.data.length, 1)
      const kept = await app.call(`/auth/roles/permissions/${shared}`, { as })
      assert.deepEqual(kept.body.data.permissions, ["auth:users.list", members])
    } finally {
      await app.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})

test("an owner role that the app named itself stays shared", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-own-owner-"))
  try {
    const { shared, organizations } = await startBefore(directory)
    await rewind(directory, async (db) => {
      await db
        .updateTable("organizations__members")
        .set({ roleId: shared })
        .execute()
    })
    const app = await startApp({ ownerRole: shared }, [], directory)
    try {
      const [{ org, owner, person }] = organizations
      const list = await app.call("/organizations/current/members", {
        as: owner,
        org,
      })
      assert.deepEqual(
        list.body.data.map(({ roleId }: any) => roleId),
        [shared, shared]
      )
      // Owners may give it, though it belongs to no organization.
      const invite = await app.call("/organizations/current/invites", {
        method: "POST",
        body: { roleId: shared },
        as: person,
        org,
      })
      assert.equal(invite.status, 200)
    } finally {
      await app.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
