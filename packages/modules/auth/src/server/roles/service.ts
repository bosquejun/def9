import {
  defineService,
  Page,
  UniqueConflictError,
  type InstalledPermission,
} from "@def9/core/server"
import type { z } from "zod"

import type { contract } from "../../contract.ts"
import auth from "../../index.ts"
import {
  keptBySystemAdmin,
  manageRolesPermission,
  systemAdminRole,
} from "../../roles.ts"
import {
  apiKeyRolesModel,
  permissionsModel,
  rolePermissionsModel,
  rolesModel,
  userRolesModel,
  usersModel,
} from "../models.ts"

type RoleId = z.output<typeof rolesModel.schema.shape.id>
type UserId = z.output<typeof usersModel.schema.shape.id>
type Pagination = z.output<
  (typeof contract.operations)["listRoleMembers"]["input"]
>["pagination"]

const roleFields = ["id", "name", "createdAt", "updatedAt"] as const
/** The user ID Def9 gives the system actor. */
const systemUserId = "system"

const isApiKeyId = (id: string) => id.startsWith("key_")

/** Stores roles, the permissions they grant, and who holds them. */
export const rolesService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, options, appError, transaction }) => {
    const users = model(usersModel)
    const roles = model(rolesModel)
    const registry = model(permissionsModel)
    const grants = model(rolePermissionsModel)
    const assignments = model(userRolesModel)
    const keyAssignments = model(apiKeyRolesModel)
    let installed: readonly InstalledPermission[] = []

    /** Inserts a row unless it exists, including when another instance adds it first. */
    async function ensure(
      exists: () => Promise<unknown>,
      create: () => Promise<unknown>
    ) {
      if (await exists()) return
      try {
        await create()
      } catch (error) {
        if (!(await exists())) throw error
      }
    }

    async function findRole(id: string) {
      const key = rolesModel.schema.shape.id.safeParse(id)
      const role = key.success
        ? await roles.findById(key.data, { select: roleFields })
        : null
      if (!role) throw appError("ROLE_NOT_FOUND", `No role with ID ${id}`)
      return role
    }

    async function requireUser(id: string) {
      const key = usersModel.schema.shape.id.safeParse(id)
      const user = key.success
        ? await users.findById(key.data, { select: ["id"] })
        : null
      if (!user) throw appError("USER_NOT_FOUND", `No user with ID ${id}`)
    }

    const nameTaken = (name: string) =>
      appError("ROLE_NAME_TAKEN", `A role named ${name} already exists.`)

    /** Writes a role name that another request may take after requireFreeName(). */
    async function writeName<Result>(
      name: string,
      write: () => Promise<Result>
    ) {
      try {
        return await write()
      } catch (error) {
        if (error instanceof UniqueConflictError) throw nameTaken(name)
        throw error
      }
    }

    async function requireFreeName(name: string, ownId?: string) {
      const [taken] = await roles.findMany({
        select: ["id"],
        where: ["name", name],
        limit: 1,
      })
      if (taken && taken.id !== ownId) {
        throw nameTaken(name)
      }
    }

    function grant(roleId: string, permission: string) {
      const id = `${roleId}:${permission}`
      return ensure(
        () => grants.findById(id, { select: ["id"] }),
        () => grants.create({ id, roleId, permission })
      )
    }

    async function assign(userId: string, roleId: string) {
      const id = `${userId}:${roleId}`
      await ensure(
        () => assignments.findById(id, { select: ["id"] }),
        () => assignments.create({ id, userId, roleId })
      )
    }

    async function roleIds(userId: string): Promise<string[]> {
      // The system actor runs with the grants of system_admin and no others.
      if (userId === systemUserId) return [systemAdminRole.id]
      if (isApiKeyId(userId)) {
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

    async function rolesOf(userId: string) {
      const ids = (await roleIds(userId)) as z.output<
        typeof rolesModel.schema.shape.id
      >[]
      if (!ids.length) return []
      return roles.findMany({
        select: roleFields,
        where: ["id", ids],
        orderBy: [["name", "asc"]],
      })
    }

    async function permissionsOf(roleId: string) {
      const rows = await grants.findMany({
        select: ["permission"],
        where: ["roleId", roleId],
        orderBy: [["permission", "asc"]],
      })
      return rows.map(({ permission }) => permission)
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
     * Whether the holder has every permission of the roles, or could grant
     * them to themselves. Roles held in a tenant count for a check inside it,
     * but managing roles is app-wide, so there it lets nobody skip the check.
     */
    async function covers(
      holderId: string,
      ids: readonly string[],
      tenantRoles: readonly string[] = []
    ) {
      // Def9 can't compare permissions that the app answers itself.
      if (options.hasPermission) return true
      const appWide = await grantedBy(await roleIds(holderId))
      if (appWide.has(manageRolesPermission)) return true
      const held = new Set([...appWide, ...(await grantedBy(tenantRoles))])
      return [...(await grantedBy(ids))].every((name) => held.has(name))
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

    return {
      assign,
      covers,
      rolesOf,
      hasSystemAdmin,
      releaseSystemAdmin,

      /**
       * Records permissions seen for the first time and grants each to
       * system_admin once, so a grant an admin removes later stays removed.
       */
      async registerPermissions(permissions: readonly InstalledPermission[]) {
        installed = permissions
        const seen = new Set(
          (await registry.findMany({ select: ["name"] })).map(
            ({ name }) => name
          )
        )
        for (const { name } of permissions) {
          if (seen.has(name)) continue
          // Granted first, so an interrupted start repeats it.
          await grant(systemAdminRole.id, name)
          await ensure(
            () => registry.findById(name, { select: ["name"] }),
            () =>
              registry.create({ name, firstSeenAt: new Date().toISOString() })
          )
        }
      },

      /**
       * Whether one caller may take over or remove another user: only with
       * every permission that user has.
       */
      canActOn: async (callerId: string, userId: string) =>
        covers(callerId, await roleIds(userId)),

      /**
       * Finds the roles to give a new API key. The creator needs every
       * permission they grant, so a key can't raise anyone's access.
       */
      async findGrantable(creatorId: string, ids: readonly string[]) {
        const found = await Promise.all([...new Set(ids)].map(findRole))
        if (
          !(await covers(
            creatorId,
            found.map(({ id }) => id)
          ))
        ) {
          throw appError(
            "ROLE_NOT_ALLOWED",
            "These roles grant permissions you don't have."
          )
        }
        return found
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

      listPermissions: () => [...installed],

      listNames: () =>
        roles.findMany({ select: ["id", "name"], orderBy: [["name", "asc"]] }),

      /** The roles the caller may give, and the names of those they ask for by ID. */
      async listChoices(
        canGrant: (roles: readonly string[]) => Promise<boolean>,
        ids: readonly string[] = []
      ) {
        const all = await roles.findMany({
          select: ["id", "name"],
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
       * Whether the user's roles grant the permission. Roles held in a tenant,
       * such as an organization, count too, for a check inside that tenant.
       */
      async hasPermission(
        userId: string,
        permission: string,
        tenantRoles: readonly string[] = []
      ) {
        const ids = [...new Set([...(await roleIds(userId)), ...tenantRoles])]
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

      async create(name: string) {
        await requireFreeName(name)
        return writeName(name, () => roles.create({ name }))
      },

      async rename(id: string, name: string) {
        const role = await findRole(id)
        if (role.id === systemAdminRole.id) {
          throw appError(
            "ROLE_PROTECTED",
            `The ${systemAdminRole.name} role can't be renamed.`
          )
        }
        await requireFreeName(name, role.id)
        await writeName(name, () => roles.update(role.id, { name }))
        return findRole(id)
      },

      async getPermissions(id: string) {
        const role = await findRole(id)
        return { id: role.id, permissions: await permissionsOf(role.id) }
      },

      /** Replaces what a role grants. A failure leaves the old grants as they were. */
      setPermissions(id: string, permissions: readonly string[]) {
        return transaction(async () => {
          const role = await findRole(id)
          const current = new Set(await permissionsOf(role.id))
          const next = new Set(permissions)
          const known = new Set<string>(installed.map(({ name }) => name))
          // A grant for a module that is no longer installed may stay.
          const unknown = [...next].filter(
            (name) => !known.has(name) && !current.has(name)
          )
          if (unknown.length) {
            throw appError(
              "UNKNOWN_PERMISSION",
              `No installed module declares ${unknown.join(", ")}.`,
              { permissions: unknown }
            )
          }
          // Without these, nobody could open the admin or fix its roles.
          const dropped =
            role.id === systemAdminRole.id
              ? keptBySystemAdmin.filter(
                  (name) =>
                    (known.has(name) || current.has(name)) && !next.has(name)
                )
              : []
          if (dropped.length) {
            throw appError(
              "ROLE_PROTECTED",
              `The ${systemAdminRole.name} role must keep ${dropped.join(" and ")}.`
            )
          }
          for (const name of next) {
            if (!current.has(name)) await grant(role.id, name)
          }
          for (const name of current) {
            if (!next.has(name)) await grants.delete(`${role.id}:${name}`)
          }
          return { id: role.id, permissions: await permissionsOf(role.id) }
        })
      },

      /** Users holding a role, most recently given it first. */
      async listMembers(roleId: string, pagination: Pagination) {
        const role = await findRole(roleId)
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
        await findRole(roleId)
        await assign(userId, roleId)
      },

      async removeRole(userId: string, roleId: string) {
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
