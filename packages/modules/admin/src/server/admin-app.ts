import { defineAdminApp } from "@def9/core/server"

import admin from "../index.ts"
import { usageService } from "./usage/service.ts"

// Vite stays out of the running app, which only reads `path`. The comments in
// the imports keep it out of a Next.js bundle as well.
const adminApp = defineAdminApp(admin, {
  path: ({ path }) => path,
  enabled: ({ enabled }) => enabled,
  usageReporter: (use) => use(usageService).reporter(),
  async build(context) {
    const { buildApp } = await import(
      /* turbopackIgnore: true */ "./bundler.ts"
    )
    await buildApp(context)
  },
  async develop(context) {
    const { developApp } = await import(
      /* turbopackIgnore: true */ "./bundler.ts"
    )
    return developApp(context)
  },
})

export default adminApp
