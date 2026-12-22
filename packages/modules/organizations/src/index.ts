import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"

/** The role auth's first admin holds, which grants every permission. */
const authAdminRole = "rol_system_admin-built-in"

const organizationsOptionsSchema = z
  .strictObject({
    ownerRole: z
      .string()
      .min(1)
      .default(authAdminRole)
      .describe(
        "The auth role someone who creates an organization holds in it, and that it always keeps a member with. Defaults to auth's built-in system_admin role, which grants every permission, inside that organization only."
      ),
    allowCreate: z
      .boolean()
      .default(true)
      .describe(
        "Whether any signed-in person may create an organization. Turn it off when only your own code creates them."
      ),
    inviteDays: z
      .int()
      .min(1)
      .max(90)
      .default(7)
      .describe("How many days an invite works for. Defaults to 7."),
    labels: z
      .strictObject({
        singular: z.string().trim().min(1).default("organization"),
        plural: z.string().trim().min(1).default("organizations"),
      })
      .prefault({})
      .describe(
        'What the admin calls an organization, such as { singular: "workspace", plural: "workspaces" }. The API, tables and permissions keep their names.'
      ),
  })
  .describe("Options for installing the organizations module.")

export type OrganizationsOptions = z.output<typeof organizationsOptionsSchema>

/**
 * Organizations: people belong to several, with a role in each, and join by
 * invite links. Installing it makes the app multi-tenant: each organization
 * is a tenant, which callers name in the Def9-Tenant header.
 */
const organizations = defineModule({
  id: "organizations",
  contract,
  options: organizationsOptionsSchema,
  server: () => import("./server/handlers.ts"),
  tenantProvider: () => import("./server/tenant.ts"),
  admin: () => import("./admin/index.ts"),
  migrations: () => import("./server/migrations.ts"),
})

export default organizations
