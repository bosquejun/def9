import { defineAdminApp } from "@def9/core/server"

import admin from "../index.ts"
import { usageService } from "./usage/service.ts"

// Vite stays out of the running app, which only reads `path`.
const adminApp = defineAdminApp(admin, {
  path: ({ path }) => path,
  enabled: ({ enabled }) => enabled,
  usageReporter: (use) => use(usageService).reporter(),
  async build(context) {
    const { buildApp } = await import("./bundler.ts")
    await buildApp(context)
  },
  async develop(context) {
    const { developApp } = await import("./bundler.ts")
    return developApp(context)
  },
})

export default adminApp
