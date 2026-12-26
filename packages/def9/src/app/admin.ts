import { z } from "zod"

import type { Module } from "../contract/module.ts"
import type { ServerModule } from "./config.ts"
import { defineEnv } from "./env.ts"

/** Variables the core reads about the admin. */
export const adminEnv = defineEnv({
  DEF9_ADMIN_DEV_URL: z
    .url({ protocol: /^https?$/ })
    .optional()
    .describe(
      "Where def9 develop serves the admin. It sets this itself, so the app can send /admin there."
    ),
  DEF9_ADMIN_DEV_TOKEN: z
    .string()
    .min(32)
    .optional()
    .meta({ secret: true })
    .describe(
      "Secret that def9 develop makes for each run, so the first admin's setup link stays the same when the app restarts. It sets this itself."
    ),
})

/** The installed modules that supply an admin app. Only one may. */
export function findAdminSources(modules: readonly (Module | ServerModule)[]) {
  return modules
    .map((entry) => ("module" in entry ? entry.module : entry))
    .filter(({ adminApp }) => adminApp)
}
