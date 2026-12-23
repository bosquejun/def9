import type { AuthUser } from "@def9/core"
import { defineHandlers } from "@def9/core/server"

import organizations from "../index.ts"
import { isService } from "./caller.ts"
import { invitesService } from "./invites/service.ts"
import { membersService } from "./members/service.ts"
import { organizationsService } from "./organizations/service.ts"

/** Operations that declare tenant: "required" always run in one. */
function tenantOf(tenant: { id: string } | undefined) {
  if (!tenant) throw new Error("Expected the operation to run in a tenant")
  return tenant.id
}

/** Joining an organization makes someone a member, which a program can't be. */
function requirePerson(
  user: AuthUser,
  error: (code: "SIGN_IN_REQUIRED") => Error
) {
  if (isService(user)) throw error("SIGN_IN_REQUIRED")
  return user
}

const handlers: ReturnType<typeof defineHandlers<typeof organizations>> =
  defineHandlers(organizations, {
    listOrganizations: ({ use, authUser }) =>
      use(organizationsService).listFor(authUser),
    createOrganization: ({ use, authUser, input, error }) =>
      use(organizationsService).create(
        input.name,
        requirePerson(authUser, error)
      ),
    adoptDefault: ({ use, authUser, input, error }) =>
      use(organizationsService).adoptDefault(
        input.name,
        requirePerson(authUser, error)
      ),
    browseOrganizations: ({ use, input }) =>
      use(organizationsService).browse(input.pagination, input.search),
    getOrganization: ({ use, authUser, tenant }) =>
      use(organizationsService).current(tenantOf(tenant), authUser),
    renameOrganization: ({ use, authUser, tenant, input }) =>
      use(organizationsService).rename(tenantOf(tenant), input.name, authUser),
    removeOrganization: ({ use, tenant }) =>
      use(organizationsService).remove(tenantOf(tenant)),
    leaveOrganization: ({ use, authUser, tenant }) =>
      use(membersService).leave(tenantOf(tenant), authUser.id),

    listMembers: ({ use, tenant }) =>
      use(membersService).list(tenantOf(tenant)),
    changeMemberRole: ({ use, tenant, input, canGrantRoles }) =>
      use(membersService).changeRole(
        tenantOf(tenant),
        input.id,
        input.roleId,
        canGrantRoles
      ),
    removeMember: ({ use, tenant, input, canGrantRoles }) =>
      use(membersService).remove(tenantOf(tenant), input.id, canGrantRoles),

    listInvites: ({ use, tenant }) =>
      use(invitesService).list(tenantOf(tenant)),
    createInvite: ({ use, tenant, input, authUser, canGrantRoles }) =>
      use(invitesService).create(
        tenantOf(tenant),
        input.roleId,
        authUser.id,
        canGrantRoles
      ),
    revokeInvite: ({ use, tenant, input }) =>
      use(invitesService).revoke(tenantOf(tenant), input.id),
    acceptInvite: ({ use, authUser, input, error, accessOf }) =>
      use(invitesService).accept(
        input.token,
        requirePerson(authUser, error),
        accessOf
      ),
  })

export default handlers
