import {
  defineContract,
  definePermissions,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { z } from "zod"

export const permissions = definePermissions({
  access: {
    label: "Open the admin",
    description:
      "Open the admin. Each screen also needs the permissions of what it calls",
  },
  manageUsage: {
    label: "Manage usage data",
    description: "Decide whether the app shares usage data with Def9",
    scope: "app",
  },
})

/** Whose screen was opened. Only Def9's own modules are named. */
export const screenOwner = z
  .enum([
    "admin",
    "auth",
    "billing",
    "organizations",
    "plan-limits",
    "home",
    "custom",
  ])
  .describe(
    "The Def9 module the screen belongs to, `home` for the admin's own, or `custom` for any other module."
  )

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
        collectsUsage: z
          .boolean()
          .describe("Whether the admin counts the screens that are opened."),
        asksAboutUsage: z
          .boolean()
          .describe(
            "Whether the caller still has to decide what the app shares with Def9."
          ),
      }),
    }),
    countScreen: mutation({
      path: "/usage",
      auth: permissions.access,
      tenant: "optional",
      rateLimit: { max: 120, window: "1m", by: "caller" },
      label: "Count Screen",
      description:
        "Adds one to how often a module's admin screens were opened, for Def9's anonymous usage data. Does nothing when that is off.",
      input: z.strictObject({ screen: screenOwner }),
      output: successOutput,
    }),
    getUsageChoice: query({
      path: "/usage-choice",
      auth: permissions.manageUsage,
      label: "Get Usage Choice",
      description:
        "Says whether the app shares anonymous usage data with Def9.",
      input: z.object({}),
      output: z.object({
        shares: z
          .boolean()
          .nullable()
          .describe("Null until someone has decided."),
        disabledBy: z
          .string()
          .nullable()
          .describe("The server setting that turns usage data off, if any."),
      }),
    }),
    chooseUsage: mutation({
      path: "/usage-choice",
      auth: permissions.manageUsage,
      label: "Choose Usage",
      description:
        "Decides whether the app shares anonymous usage data with Def9.",
      input: z.strictObject({ shares: z.boolean() }),
      output: successOutput,
    }),
  },
})
