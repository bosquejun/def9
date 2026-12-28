import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"
import { defaultOwnerRole, formerOwnerRole } from "./owner-role.ts"

const organizationsOptionsSchema = z
  .strictObject({
    ownerRole: z
      .string()
      .min(1)
      .default(defaultOwnerRole)
      // The migration moved every member off it, so it can't mark owners.
      .transform((id) => (id === formerOwnerRole ? defaultOwnerRole : id))
      .describe(
        "The auth role someone who creates an organization holds in it, and that it always keeps a member with. Defaults to auth's built-in owner role, which grants every permission that counts inside an organization."
      ),
    allowCreate: z
      .boolean()
      .default(true)
      .describe(
        "Whether any signed-in person may create an organization. Turned off, it takes the organizations.create permission."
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
