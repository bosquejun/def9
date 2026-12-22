import { defineContract, definePermissions, query } from "@def9/core"
import { z } from "zod"

export const permissions = definePermissions({
  access: {
    label: "Open the admin",
    description:
      "Open the admin. Each screen also needs the permissions of what it calls",
  },
})

export const contract = defineContract({
  api: { baseSegment: "admin" },
  permissions,
  operations: {
    getAccess: query({
      path: "/access",
      auth: permissions.access,
      // Inside a tenant, roles held there count, so an organization's owner
      // can open the admin to run it.
      tenant: "optional",
      label: "Get Access",
      description:
        "Succeeds when the caller may open the admin, app-wide or, with the Def9-Tenant header, inside that tenant.",
      input: z.object({}),
      output: z.object({
        success: z.literal(true),
        userId: z.string(),
        permissions: z.array(z.string()),
      }),
    }),
  },
})
