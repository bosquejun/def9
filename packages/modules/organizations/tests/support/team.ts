import assert from "node:assert/strict"

import { startApp } from "./app.ts"

export const ownerRole = "rol_tenant_owner-built-in"
const membersPath = "/organizations/current/members"
const invitesPath = "/organizations/current/invites"

/** An organization with an owner, a member manager and a viewer. */
export async function startTeam() {
  const app = await startApp()
  const { call } = app

  const owner = await app.signUp("owner@example.test", "Owner")
  const created = await call("/organizations", {
    method: "POST",
    body: { name: "Acme" },
    as: owner,
  })
  const org: string = created.body.data.id

  const invite = (as: string, roleId: string) =>
    call(invitesPath, { method: "POST", body: { roleId }, as, org })

  async function join(name: string, roleId: string) {
    const as = await app.signUp(`${name}@example.test`, name)
    const { body } = await invite(owner, roleId)
    const joined = await call("/organizations/invites/accept", {
      method: "POST",
      body: { token: body.data.token },
      as,
    })
    assert.equal(joined.status, 200)
    return as
  }

  /** Creates a role that belongs to the organization. */
  const createOwnRole = (name: string, permissions: string[]) =>
    app.createRole(name, permissions, { as: owner, org })

  const roles = {
    manager: await createOwnRole("manager", ["organizations:members.manage"]),
    renamer: await createOwnRole("renamer", [
      "organizations:organization.manage",
    ]),
    viewer: await createOwnRole("viewer", []),
  }
  const manager = await join("manager", roles.manager)
  const viewer = await join("viewer", roles.viewer)

  async function memberId(name: string) {
    const { body } = await call(membersPath, { as: owner, org })
    const found = body.data.find(
      ({ email }: { email: string }) => email === `${name}@example.test`
    )
    return found?.id as string | undefined
  }

  return {
    ...app,
    createOwnRole,
    org,
    owner,
    manager,
    viewer,
    roles,
    invite,
    join,
    memberId,
    changeRole: async (as: string, name: string, roleId: string) =>
      call(`${membersPath}/${await memberId(name)}`, {
        method: "PATCH",
        body: { roleId },
        as,
        org,
      }),
    remove: async (as: string, name: string) =>
      call(`${membersPath}/${await memberId(name)}`, {
        method: "DELETE",
        as,
        org,
      }),
  }
}
