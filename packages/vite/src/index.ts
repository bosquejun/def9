import {
  defineSite,
  siteAllowSchema,
  sitePathSchema,
} from "@def9/core/adapters"
import { z } from "zod"

const viteSiteOptionsSchema = z
  .strictObject({
    path: sitePathSchema
      .default("/")
      .describe("Where the app serves the site. Defaults to /."),
    root: z
      .string()
      .min(1)
      .default("./web")
      .describe(
        "The folder with the Vite app's index.html, relative to the file that calls viteSite(). Defaults to ./web."
      ),
    allow: siteAllowSchema.optional(),
  })
  .describe("Options for a module's Vite app.")

export type ViteSiteOptions = z.input<typeof viteSiteOptionsSchema>

/**
 * A module's site, made with Vite. Default-export it from the file that the
 * module's `site` loader imports. Vite reads the folder's own vite.config, and
 * Def9 only sets the address, the output folder and the development server.
 */
export function viteSite(options: ViteSiteOptions = {}) {
  return defineSite({
    ...viteSiteOptionsSchema.parse(options),
    // Vite stays out of the running app, which only serves the built files.
    async build(context) {
      const { buildSite } = await import("./bundler.ts")
      await buildSite(context)
    },
    async develop(context) {
      const { developSite } = await import("./bundler.ts")
      return developSite(context)
    },
  })
}
