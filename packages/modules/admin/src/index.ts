import { defineModule } from "@def9/core"
import { z } from "zod"

import { contract } from "./contract.ts"

const adminOptionsSchema = z
  .strictObject({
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
 * host serves at /admin. Leave it out for a headless app.
 */
const admin = defineModule({
  id: "admin",
  contract,
  options: adminOptionsSchema,
  server: () => import("./server/handlers.ts"),
  adminApp: () => import("./server/admin-app.ts"),
})

export default admin
