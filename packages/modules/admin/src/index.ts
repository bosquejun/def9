import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"

const asset = z
  .string()
  .regex(/^\/[A-Za-z0-9_-][A-Za-z0-9_./-]*$/, "Use a root-relative asset path.")
  .refine((path) => !path.includes(".."))
const color = z
  .string()
  .regex(/^#[a-fA-F0-9]{6}$/, "Use a six-digit hex color.")
const branding = z.strictObject({
  logo: asset.optional(),
  logoDark: asset.optional(),
  favicon: asset.optional(),
  colors: z.strictObject({ primary: color, foreground: color }).optional(),
})
const adminOptionsSchema = z
  .strictObject({
    enabled: z
      .boolean()
      .default(true)
      .describe(
        "Whether to build and serve the admin. Set false for a server without a frontend. Defaults to true."
      ),
    branding: branding
      .optional()
      .describe("Logo paths, favicon and primary action colors."),
    shellModule: z
      .string()
      .min(1)
      .optional()
      .describe("Installed module providing the custom admin layout."),
    path: z
      .templateLiteral(["/", z.string()])
      .default("/admin")
      .describe("Where the app serves the admin. Defaults to /admin."),
    title: z
      .string()
      .trim()
      .min(1)
      .default("Admin")
      .describe("Name in the sidebar and the browser tab. Defaults to Admin."),
  })
  .describe("Options for installing the admin module.")

export type AdminOptions = z.output<typeof adminOptionsSchema>

/**
 * The admin module. It collects the screens of every installed module that has
 * an `admin` loader into one React app, which `def9 build` bundles and the
 * host serves at /admin. Leave it out, or set `enabled: false`, for a headless
 * app.
 */
const admin = defineModule({
  id: "admin",
  contract,
  options: adminOptionsSchema,
  server: () => import("./server/handlers.ts"),
  publicAppearance: (options: unknown) => {
    const { title, branding } = adminOptionsSchema.parse(options)
    return { title, branding }
  },
  adminApp: () => import("./server/admin-app.ts"),
  migrations: () => import("./server/migrations.ts"),
})

export default admin
