import { defineService, type InstalledPermission } from "@def9/core/server"
import type { z } from "zod"

import auth from "../../index.ts"
import {
  authenticatedRole,
  ownerRole,
  publicRole,
  systemAdminRole,
} from "../../roles.ts"
import { appItself } from "../tenant.ts"
import {
  permissionsModel,
  rolePermissionsModel,
  rolesModel,
} from "../models.ts"

type RoleId = z.output<typeof rolesModel.schema.shape.id>
const ownerRoleId = ownerRole.id as RoleId

/** What the installed modules declare. */
type Declared = Readonly<{
  installed: readonly InstalledPermission[]
  /** Names of the permissions that count outside organizations only. */
  appWide: ReadonlySet<string>
  hasTenants: boolean
}>

export const roleFields = ["id", "name", "createdAt", "updatedAt"] as const

/** Stores what roles grant, and fills the built-in ones at startup. */
export const roleGrantsService = defineService(auth, {
  lifetime: "module",
  setup: ({ appError, model, transaction }) => {
    let declared: Declared = {
      installed: [],
      appWide: new Set(),
      hasTenants: false,
    }
    let authenticatedName: string = authenticatedRole.name
    const roles = model(rolesModel)
    const registry = model(permissionsModel)
    const grants = model(rolePermissionsModel)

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

    function grant(roleId: string, permission: string) {
      const id = `${roleId}:${permission}`
      return ensure(
        () => grants.findById(id, { select: ["id"] }),
        () => grants.create({ id, roleId, permission })
      )
    }

    async function permissionsOf(roleId: string) {
      const rows = await grants.findMany({
        select: ["permission"],
        where: ["roleId", roleId],
        orderBy: [["permission", "asc"]],
      })
      return rows.map(({ permission }) => permission)
    }

    const hasOwnerRole = async () =>
      (await roles.findById(ownerRoleId, { select: ["id"] })) !== null

    /** A built-in role's name, or another when a role of the app's has it. */
    async function freeName(wanted: string, instead: string) {
      const taken = new Set(
        (
          await roles.findMany({
            select: ["name"],
            where: ["tenantId", appItself],
          })
        ).map(({ name }) => name)
      )
      let name = wanted
      for (let number = 1; taken.has(name); number++) {
        name = `${instead}${number === 1 ? "" : ` ${number}`}`
      }
      return name
    }

    /** Adds the roles that everyone, or everyone signed in, has. They grant nothing yet. */
    async function addAutomaticRoles() {
      const wanted = [
        [publicRole, "Public (built in)"],
        [authenticatedRole, "Authenticated (built in)"],
      ] as const
      for (const [role, instead] of wanted) {
        const id = role.id as RoleId
        await ensure(
          () => roles.findById(id, { select: ["id"] }),
          async () =>
            roles.create({
              id,
              name: await freeName(role.name, instead),
              tenantId: appItself,
            })
        )
      }
      const stored = await roles.findById(authenticatedRole.id as RoleId, {
        select: ["name"],
      })
      if (stored) authenticatedName = stored.name
    }

    /**
     * Adds the owner role with what system_admin grants, except what counts
     * app-wide only. Owners held system_admin before this role existed, so
     * a permission the app took from it stays gone for them.
     */
    function addOwnerRole(appWide: ReadonlySet<string>) {
      return ensure(hasOwnerRole, () =>
        transaction(async () => {
          await roles.create({
            id: ownerRoleId,
            name: await freeName(ownerRole.name, "Organization owner"),
            tenantId: appItself,
          })
          for (const name of await permissionsOf(systemAdminRole.id)) {
            if (!appWide.has(name)) await grant(ownerRole.id, name)
          }
        })
      )
    }

    return {
      ensure,
      grant,
      permissionsOf,

      declared: () => declared,

      /** What the role of every signed-in person is called in this app. */
      authenticatedName: () => authenticatedName,

      /** Finds a role of one of these organizations, or of the app itself. */
      async findRole(id: string, tenantIds: readonly string[]) {
        const key = rolesModel.schema.shape.id.safeParse(id)
        const role = key.success
          ? await roles.findById(key.data, {
              select: [...roleFields, "tenantId"],
              where: ["tenantId", tenantIds],
            })
          : null
        if (!role) throw appError("ROLE_NOT_FOUND", `No role with ID ${id}`)
        return role
      },

      /**
       * Records permissions seen for the first time and grants each to the
       * built-in roles once, so a grant an admin removes later stays removed.
       * The owner role gets those that count inside a tenant.
       */
      async seed(next: Declared) {
        declared = next
        const { installed, appWide, hasTenants } = next
        await addAutomaticRoles()
        if (hasTenants) await addOwnerRole(appWide)
        // An app that dropped its organizations may add them again.
        const ownerExists = await hasOwnerRole()
        const seen = new Set(
          (await registry.findMany({ select: ["name"] })).map(
            ({ name }) => name
          )
        )
        for (const { name } of installed) {
          if (seen.has(name)) continue
          // Granted first, so an interrupted start repeats it.
          await grant(systemAdminRole.id, name)
          if (ownerExists && !appWide.has(name)) await grant(ownerRole.id, name)
          await ensure(
            () => registry.findById(name, { select: ["name"] }),
            () =>
              registry.create({ name, firstSeenAt: new Date().toISOString() })
          )
        }
      },
    }
  },
})
