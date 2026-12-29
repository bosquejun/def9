import { defineService, UniqueConflictError } from "@def9/core/server"

import auth from "../../index.ts"
import {
  isAutomaticRole,
  isBuiltInRole,
  keptBySystemAdmin,
  mayGrantPermission,
  ownerRole,
  systemAdminRole,
} from "../../roles.ts"
import { rolePermissionsModel, rolesModel } from "../models.ts"
import { appItself } from "../tenant.ts"
import { roleGrantsService } from "./grants.ts"

/** Who changes a role, and in which organization, if any. */
export type RoleEditor = {
  tenantId: string
  canGrantRoles: (roles: readonly string[]) => Promise<boolean>
  grantedPermissions: () => Promise<string[]>
}

/**
 * Creates and changes roles: the app's own, or one organization's. In an
 * organization, nobody can change a role that grants more than they have, or
 * add a permission they don't have, so managing roles raises nobody's access.
 */
export const roleEditorService = defineService(auth, {
  lifetime: "module",
  setup: ({ model, appError, transaction, use }) => {
    const roles = model(rolesModel)
    const grants = model(rolePermissionsModel)
    const { declared, findRole, grant, permissionsOf } = use(roleGrantsService)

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

    /** Names are unique in each organization, where none may pass for the owner role. */
    async function requireFreeName(
      name: string,
      tenantId: string,
      ownId?: string
    ) {
      const taken = await roles.findMany({
        select: ["id", "tenantId"],
        where: [
          ["name", name],
          ["tenantId", [appItself, tenantId]],
        ],
      })
      const clashes = taken.some(
        (role) =>
          role.id !== ownId &&
          (role.tenantId === tenantId || role.id === ownerRole.id)
      )
      if (clashes) throw nameTaken(name)
    }

    /** Finds a role to show: one of the organization's own, or the owner role. */
    async function findVisible(id: string, tenantId: string) {
      const shared = id === ownerRole.id ? [appItself] : []
      return findRole(id, [tenantId, ...shared])
    }

    async function findEditable(id: string, editor: RoleEditor) {
      const role = await findVisible(id, editor.tenantId)
      if (role.tenantId !== editor.tenantId) {
        throw appError(
          "ROLE_PROTECTED",
          `The ${role.name} role is the same in every organization, so it can't be changed in one.`
        )
      }
      if (
        editor.tenantId !== appItself &&
        !(await editor.canGrantRoles([role.id]))
      ) {
        throw appError(
          "ROLE_NOT_ALLOWED",
          `The ${role.name} role grants permissions you don't have.`
        )
      }
      return role
    }

    /** What a role in an organization grants there, without what does nothing in one. */
    async function shownPermissions(id: string, tenantId: string) {
      const { appWide } = declared()
      const granted = await permissionsOf(id)
      return tenantId === appItself
        ? granted
        : granted.filter((name) => !appWide.has(name))
    }

    return {
      async create(name: string, tenantId: string) {
        await requireFreeName(name, tenantId)
        const { tenantId: _, ...role } = await writeName(name, () =>
          roles.create({ name, tenantId })
        )
        return role
      },

      async rename(id: string, name: string, editor: RoleEditor) {
        const role = await findEditable(id, editor)
        if (role.id === systemAdminRole.id || isAutomaticRole(role.id)) {
          throw appError(
            "ROLE_PROTECTED",
            `The ${role.name} role can't be renamed.`
          )
        }
        await requireFreeName(name, editor.tenantId, role.id)
        await writeName(name, () => roles.update(role.id, { name }))
        const { tenantId: _, ...renamed } = await findVisible(
          id,
          editor.tenantId
        )
        return renamed
      },

      /** Whether the editor may remove the role. */
      async canRemove(
        id: string,
        editor: Omit<RoleEditor, "grantedPermissions">
      ) {
        if (isBuiltInRole(id)) return false
        return editor.tenantId === appItself || editor.canGrantRoles([id])
      },

      /**
       * Every permission a role can grant. Without organizations every role is
       * held app-wide, so scopes mean nothing.
       */
      async listPermissions({ tenantId, grantedPermissions }: RoleEditor) {
        const { installed, hasTenants } = declared()
        if (tenantId === appItself) {
          return installed.map(({ scope, ...permission }) =>
            hasTenants ? { ...permission, scope } : permission
          )
        }
        const held = new Set(await grantedPermissions())
        return installed
          .filter(({ scope }) => scope !== "app")
          .map((permission) => ({
            ...permission,
            grantable: held.has(permission.name),
          }))
      },

      async getPermissions(id: string, tenantId: string) {
        const role = await findVisible(id, tenantId)
        return {
          id: role.id,
          permissions: await shownPermissions(role.id, tenantId),
        }
      },

      /** Replaces what a role grants. A failure leaves the old grants as they were. */
      async setPermissions(
        id: string,
        permissions: readonly string[],
        editor: RoleEditor
      ) {
        const { tenantId } = editor
        const role = await findEditable(id, editor)
        const held =
          tenantId === appItself
            ? undefined
            : new Set(await editor.grantedPermissions())
        return transaction(async () => {
          const { installed, appWide } = declared()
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
          const missing = held
            ? [...next].filter(
                (name) =>
                  appWide.has(name) || (!held.has(name) && !current.has(name))
              )
            : []
          if (missing.length) {
            throw appError(
              "ROLE_NOT_ALLOWED",
              `You don't have ${missing.join(" or ")} in this organization, so a role here can't grant it.`
            )
          }
          const beyond =
            role.id === ownerRole.id
              ? [...next].filter(
                  (name) => appWide.has(name) && !current.has(name)
                )
              : []
          if (beyond.length) {
            throw appError(
              "ROLE_PROTECTED",
              `The ${role.name} role is only held inside an organization, so it can't grant ${beyond.join(" or ")}.`
            )
          }
          const refused = installed.filter(
            (permission) =>
              next.has(permission.name) &&
              !current.has(permission.name) &&
              !mayGrantPermission(role.id, permission)
          )
          if (refused.length) {
            throw appError(
              "ROLE_PROTECTED",
              `The ${role.name} role can't grant ${refused.map(({ name }) => name).join(" or ")}, because nobody chooses who has it.`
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
    }
  },
})
