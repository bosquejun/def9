import { defineContract, definePermissions, query, successOutput } from "def9"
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
      label: "Get Access",
      description: "Succeeds when the caller may open the admin.",
      input: z.object({}),
      output: successOutput,
    }),
  },
})
