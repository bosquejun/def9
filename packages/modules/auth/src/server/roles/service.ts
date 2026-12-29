import {
  defineService,
  Page,
  type InstalledPermission,
} from "@def9/core/server"
import type { AuthUser } from "@def9/core"
import type { PermissionScope } from "@def9/core/adapters"
import { z } from "zod"

import type { contract } from "../../contract.ts"
import auth from "../../index.ts"
import {
  authenticatedRole,
  isAutomaticRole,
  manageRolesPermission,
  ownerRole,
  publicRole,
  systemAdminRole,
} from "../../roles.ts"
import {
  apiKeyRolesModel,
  apiKeysModel,
  rolePermissionsModel,
  rolesModel,
  userRolesModel,
  usersModel,
} from "../models.ts"
import { isExpired } from "../expiry.ts"
import { appItself } from "../tenant.ts"
import { roleFields, roleGrantsService } from "./grants.ts"

type RoleId = z.output<typeof rolesModel.schema.shape.id>
type UserId = z.output<typeof usersModel.schema.shape.id>
type KeyId = z.output<typeof apiKeysModel.schema.shape.id>
type Pagination = z.output<
  (typeof contract.operations)["listRoleMembers"]["input"]
>["pagination"]

/** The user ID Def9 gives the system actor. */
const systemUserId = "system"

const ownerIsNotAppWide =
  "The built-in owner role is only held inside an organization."

const isAutomatic =
  "Def9 decides who has this role, so nobody can give it or take it away."

const isApiKeyId = (id: string) => id.startsWith("key_")

/** Whoever a check is about. Without a principal, an ID that isn't a key's is a person's. */
type Holder = Pick<AuthUser, "id" | "principal">

const isPerson = ({ id, principal }: Holder) =>
  principal !== "service" && id !== systemUserId && !isApiKeyId(id)

/** Stores roles, the permissions they grant, and who holds them. */
export const rolesService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError, transaction, use }) => {
    const users = model(usersModel)
    const roles = model(rolesModel)
    const grants = model(rolePermissionsModel)
    const assignments = model(userRolesModel)
    const keyAssignments = model(apiKeyRolesModel)
    const keys = model(apiKeysModel)
    const { authenticatedName, declared, ensure, findRole, seed } =
      use(roleGrantsService)

    async function requireUser(id: string) {
      const key = usersModel.schema.shape.id.safeParse(id)
      const user = key.success
        ? await users.findById(key.data, { select: ["id"] })
        : null
      if (!user) throw appError("USER_NOT_FOUND", `No user with ID ${id}`)
    }

    async function assign(userId: string, roleId: string) {
      const id = `${userId}:${roleId}`
      await ensure(
        () => assignments.findById(id, { select: ["id"] }),
        () => assignments.create({ id, userId, roleId })
      )
    }

    /**
     * The roles someone was given app-wide, or in the tenant. Only a key's roles
     * in a tenant are stored here, since the tenant's module has everyone else's.
     */
    async function roleIds(
      userId: string,
      tenantId = appItself
    ): Promise<string[]> {
      // The system actor runs with the grants of system_admin and no others.
      if (userId === systemUserId) return [systemAdminRole.id]
      if (isApiKeyId(userId)) {
        const key = await keys.findById(userId as KeyId, {
          select: ["tenantId"],
        })
        // A key works in the one place it belongs to.
        if (key?.tenantId !== tenantId) return []
        const rows = await keyAssignments.findMany({
          select: ["roleId"],
          where: ["keyId", userId],
        })
        return rows.map(({ roleId }) => roleId)
      }
      const rows = await assignments.findMany({
        select: ["roleId"],
        where: ["userId", userId],
      })
      return rows.map(({ roleId }) => roleId)
    }

    /** The roles that count where a check is made: those held in its tenant, if any. */
    async function heldRoles(holder: Holder, scope?: PermissionScope) {
      if (scope && !isApiKeyId(holder.id)) return scope.roles
      const given = await roleIds(holder.id, scope?.tenant)
      return isPerson(holder) ? [...given, authenticatedRole.id] : given
    }

    /** What everyone may do, which counts for whoever asks outside a tenant. */
    async function grantedToEveryone() {
      const granted = await grantedBy([publicRole.id])
      return declared()
        .installed.filter(({ name, visitors }) => visitors && granted.has(name))
        .map(({ name }) => name)
    }

    /** The roles someone has, for people to see. A person always has one. */
    async function rolesOf(userId: string, tenantId?: string) {
      const given = await roleIds(userId, tenantId)
      const ids = (
        isPerson({ id: userId }) ? [...given, authenticatedRole.id] : given
      ) as RoleId[]
      if (!ids.length) return []
      return roles.findMany({
        select: roleFields,
        where: ["id", ids],
        orderBy: [["name", "asc"]],
      })
    }

    async function grantedBy(ids: readonly string[]) {
      if (!ids.length) return new Set<string>()
      const rows = await grants.findMany({
        select: ["permission"],
        where: ["roleId", ids],
      })
      return new Set(rows.map(({ permission }) => permission))
    }

    /**
     * Whether the roles may be held where the check is made. An organization
     * has its own, and those that all of them share. The app has the rest.
     * A role that was removed grants nothing, so it fits anywhere, but an ID
     * that no role could have fits nowhere.
     */
    async function fit(ids: readonly string[], scope?: PermissionScope) {
      if (!ids.length) return true
      const known = z.array(rolesModel.schema.shape.id).safeParse(ids)
      if (!known.success) return false
      const found = await roles.findMany({
        select: ["id", "tenantId"],
        where: ["id", known.data],
      })
      const shared = [ownerRole.id, ...(scope?.shared ?? [])]
      return found.every(({ id, tenantId }) => {
        if (isAutomaticRole(id)) return false
        return scope
          ? tenantId === scope.tenant || shared.includes(id)
          : tenantId === appItself && id !== ownerRole.id
      })
    }

    /**
     * Whether the holder has every permission of the roles, or could grant
     * them to themselves. Inside a tenant only the roles held there count, and
     * managing its roles lets nobody skip the check, because a role there can
     * only grant what whoever edits it has. App-wide permissions do nothing
     * there, so they need no cover.
     */
    async function covers(
      holder: Holder,
      ids: readonly string[],
      scope?: PermissionScope
    ) {
      if (!(await fit(ids, scope))) return false
      // Def9 can't compare permissions that the app answers itself.
      if (options.hasPermission) return true
      const held = await grantedBy(await heldRoles(holder, scope))
      if (!scope) {
        if (held.has(manageRolesPermission)) return true
        for (const name of await grantedToEveryone()) held.add(name)
      }
      return [...(await grantedBy(ids))].every(
        (name) => held.has(name) || (scope && declared().appWide.has(name))
      )
    }

    /** Whether the user is the only one left holding system_admin. */
    async function isLastSystemAdmin(userId: string) {
      const holders = await assignments.findMany({
        select: ["userId"],
        where: ["roleId", systemAdminRole.id],
        limit: 2,
      })
      return holders.length === 1 && holders[0].userId === userId
    }

    async function hasSystemAdmin() {
      const holders = await assignments.findMany({
        select: ["id"],
        where: ["roleId", systemAdminRole.id],
        limit: 1,
      })
      return holders.length > 0
    }

    /**
     * Takes system_admin away from a user, unless they are the last one
     * holding it. The transaction keeps admins released at the same moment
     * from each counting on the other.
     */
    function releaseSystemAdmin(userId: string) {
      return transaction(async () => {
        if (await isLastSystemAdmin(userId)) return false
        await assignments.delete(`${userId}:${systemAdminRole.id}`)
        return true
      })
    }

    /**
     * Whether an account, or an API key that still works, has this ID. One in
     * another form comes from an app that keeps its users elsewhere.
     */
    async function accountExists(id: string) {
      const user = usersModel.schema.shape.id.safeParse(id)
      if (user.success) {
        return (await users.findById(user.data, { select: ["id"] })) !== null
      }
      const key = apiKeysModel.schema.shape.id.safeParse(id)
      if (!key.success) return true
      const row = await keys.findById(key.data, { select: ["expiresAt"] })
      return row !== null && !isExpired(row.expiresAt)
    }

    return {
      accountExists,
      assign,
      covers,
      rolesOf,
      hasSystemAdmin,
      isLastSystemAdmin,
      releaseSystemAdmin,

      /** Takes in what the installed modules declare, before anyone calls. */
      async registerPermissions(
        permissions: readonly InstalledPermission[],
        hasTenants: boolean
      ) {
        const appWide = new Set(
          permissions
            .filter(({ scope }) => scope === "app")
            .map(({ name }) => name)
        )
        await seed({ installed: permissions, appWide, hasTenants })
      },

      /**
       * Whether one caller may take over or remove another user: only with
       * every permission that user was given. What every account has doesn't
       * count, or an API key could act on nobody.
       */
      canActOn: async (caller: Holder, userId: string) =>
        covers(caller, await roleIds(userId)),

      /** Adds the role every person has to those an app's own lookup returned. */
      withAuthenticated(user: AuthUser): AuthUser {
        if (!isPerson(user)) return user
        const given = Array.isArray(user.roles) ? user.roles : []
        const name = authenticatedName()
        return given.includes(name)
          ? user
          : { ...user, roles: [...given, name] }
      },

      /** Whether the public role grants the permission. */
      visitorsMay: async (permission: string) =>
        (await grants.findById(`${publicRole.id}:${permission}`, {
          select: ["id"],
        })) !== null,

      /**
       * Finds the roles to give a new API key. The creator needs every
       * permission they grant, so a key can't raise anyone's access.
       */
      async findGrantable(
        ids: readonly string[],
        canGrant: (roles: readonly string[]) => Promise<boolean>,
        tenantId: string
      ) {
        const found = await Promise.all(
          [...new Set(ids)].map((id) => findRole(id, [appItself, tenantId]))
        )
        if (
          tenantId === appItself &&
          found.some(({ id }) => id === ownerRole.id)
        ) {
          throw appError("ROLE_NOT_ALLOWED", ownerIsNotAppWide)
        }
        if (!(await canGrant(found.map(({ id }) => id)))) {
          throw appError(
            "ROLE_NOT_ALLOWED",
            "These roles belong elsewhere, or grant permissions you don't have."
          )
        }
        return found.map(({ id, name }) => ({ id, name }))
      },

      async assignToKey(keyId: string, roleId: string) {
        await keyAssignments.create({ id: `${keyId}:${roleId}`, keyId, roleId })
      },

      /** The roles of several keys, by key ID. */
      async rolesOfKeys(keyIds: readonly string[]) {
        const held = keyIds.length
          ? await keyAssignments.findMany({
              select: ["keyId", "roleId"],
              where: ["keyId", [...keyIds]],
            })
          : []
        const ids = [...new Set(held.map(({ roleId }) => roleId))]
        const named = ids.length
          ? await roles.findMany({
              select: ["id", "name"],
              where: ["id", ids as RoleId[]],
              orderBy: [["name", "asc"]],
            })
          : []
        return (keyId: string) =>
          named.filter(({ id }) =>
            held.some((row) => row.keyId === keyId && row.roleId === id)
          )
      },

      /** Roles to give someone app-wide, which leaves out the owner role and those nobody gives. */
      async listNames() {
        const all = await roles.findMany({
          select: ["id", "name"],
          where: ["tenantId", appItself],
          orderBy: [["name", "asc"]],
        })
        return all.filter(
          ({ id }) => id !== ownerRole.id && !isAutomaticRole(id)
        )
      },

      /**
       * The roles the caller may give, and the names of those they ask for by
       * ID. An organization's roles are never named to anyone outside it.
       */
      async listChoices(
        canGrant: (roles: readonly string[]) => Promise<boolean>,
        { ids = [], tenantId }: { ids?: readonly string[]; tenantId: string }
      ) {
        const all = await roles.findMany({
          select: ["id", "name"],
          where: ["tenantId", [appItself, tenantId]],
          orderBy: [["name", "asc"]],
        })
        const choices = []
        for (const role of all) {
          const grantable = await canGrant([role.id])
          if (grantable || ids.includes(role.id)) {
            choices.push({ ...role, grantable })
          }
        }
        return choices
      },

      /**
       * Whether the user's roles grant the permission. A check inside a
       * tenant, such as an organization, names the roles they hold there, and
       * no others count.
       */
      async hasPermission(
        holder: Holder,
        permission: string,
        scope?: PermissionScope
      ) {
        const ids = [...(await heldRoles(holder, scope))]
        if (!ids.length) return false
        const found = await grants.findMany({
          select: ["id"],
          where: [
            ["roleId", ids],
            ["permission", permission],
          ],
          limit: 1,
        })
        return found.length > 0
      },

      /** The roles someone may see there: its own, and the owner role. */
      async visibleIn(tenantId: string): Promise<RoleId[]> {
        const own = await roles.findMany({
          select: ["id"],
          where: ["tenantId", tenantId],
        })
        const ids = own.map(({ id }) => id)
        return tenantId === appItself ? ids : [ownerRole.id as RoleId, ...ids]
      },

      /** Users holding a role, most recently given it first. */
      async listMembers(roleId: string, pagination: Pagination) {
        const role = await findRole(roleId, [appItself])
        const held = await assignments.findMany({
          select: ["userId", "createdAt"],
          where: ["roleId", role.id],
          orderBy: [["createdAt", "desc"]],
          pagination,
        })
        const ids = held.data.map(({ userId }) => userId) as UserId[]
        const found = ids.length
          ? await users.findMany({
              select: ["id", "email", "name"],
              where: ["id", ids],
            })
          : []
        const byId = new Map(found.map((user) => [user.id as string, user]))
        return new Page(
          held.data.flatMap(({ userId, createdAt }) => {
            const user = byId.get(userId)
            return user ? [{ ...user, assignedAt: createdAt }] : []
          }),
          held.pagination
        )
      },

      async listUserRoles(userId: string) {
        await requireUser(userId)
        return rolesOf(userId)
      },

      async assignRole(userId: string, roleId: string) {
        await requireUser(userId)
        const role = await findRole(roleId, [appItself])
        if (role.id === ownerRole.id) {
          throw appError("ROLE_PROTECTED", ownerIsNotAppWide)
        }
        if (isAutomaticRole(role.id)) {
          throw appError("ROLE_PROTECTED", isAutomatic)
        }
        await assign(userId, roleId)
      },

      async removeRole(userId: string, roleId: string) {
        if (isAutomaticRole(roleId)) {
          throw appError("ROLE_PROTECTED", isAutomatic)
        }
        if (roleId === systemAdminRole.id) {
          if (await releaseSystemAdmin(userId)) return
          throw appError(
            "LAST_SYSTEM_ADMIN",
            `Give another user the ${systemAdminRole.name} role first.`
          )
        }
        await assignments.delete(`${userId}:${roleId}`)
      },
    }
  },
})
