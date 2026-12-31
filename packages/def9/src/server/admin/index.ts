import { existsSync } from "node:fs"
import { join } from "node:path"

import { adminEnv } from "../../app/admin.ts"
import { installedModule, type AppConfig } from "../../app/config.ts"
import type { Logger } from "../../app/logger.ts"
import type { AdminMount } from "../../app/providers.ts"
import { loadEnabledAdmin } from "./app.ts"
import { findAdminEntries } from "./entries.ts"

export { findAdminScreens } from "./entries.ts"
export { findAdminLinks, type AdminLinks } from "./links.ts"
export {
  defineAdminApp,
  type AdminApp,
  type AdminAppContext,
  type AdminEntry,
} from "./app.ts"

const outDirOf = (appRoot: string) => join(appRoot, "dist", "admin-app")
const workDirOf = (appRoot: string) => join(appRoot, "dist", ".admin")

async function prepareAdmin(
  config: AppConfig,
  appRoot: string,
  workDir = workDirOf(appRoot)
) {
  const admin = await loadEnabledAdmin(config)
  if (!admin) return undefined
  const entries = await findAdminEntries(config, appRoot)
  const { app, options, path } = admin
  const tenants = config.modules.some(
    (entry) => installedModule(entry).module.tenantProvider !== undefined
  )
  return { app, path, options, entries, tenants, appRoot, workDir }
}

/** Where a host keeps the admin's files, when that isn't the app's `dist`. */
export type AdminFolders = {
  /** Gets the built files. Whatever it had before is removed. */
  outDir?: string
  /** For generated source files and the bundler's cache. */
  workDir?: string
}

/** The path the app serves the admin at, such as /admin, or undefined when it has none or turned it off. */
export async function findAdminPath(config: AppConfig) {
  return (await loadEnabledAdmin(config))?.path
}

/** Bundles the admin for the browser. Returns its path, or undefined in a headless app. */
export async function buildAdmin(
  config: AppConfig,
  appRoot = process.cwd(),
  { outDir = outDirOf(appRoot), workDir }: AdminFolders = {}
) {
  const admin = await prepareAdmin(config, appRoot, workDir)
  if (!admin) return undefined
  const { app, path, ...context } = admin
  await app.build({ ...context, outDir })
  return path
}

/**
 * Serves the admin with hot reload. `def9 develop` gives it a port, and the
 * API's address to forward calls to. A framework that passes requests on to it
 * needs neither, since it answers API calls itself.
 */
export async function developAdmin(
  config: AppConfig,
  server: { port?: number; apiUrl?: string },
  appRoot = process.cwd(),
  { workDir }: Pick<AdminFolders, "workDir"> = {}
) {
  const admin = await prepareAdmin(config, appRoot, workDir)
  if (!admin)
    throw new Error(
      "The app has no admin module installed, or it is turned off"
    )
  const { app, path: _, ...context } = admin
  return app.develop({ ...context, ...server })
}

/** Finds what the host serves at the admin's path, or undefined when there is nothing. */
export async function mountAdmin(
  config: AppConfig,
  appRoot: string,
  logger: Logger
): Promise<AdminMount | undefined> {
  const admin = await loadEnabledAdmin(config)
  if (!admin) return undefined
  const { path } = admin
  const redirect = adminEnv.values().DEF9_ADMIN_DEV_URL
  if (redirect) return { path, redirect }
  const directory = outDirOf(appRoot)
  if (existsSync(join(directory, "index.html"))) return { path, directory }
  logger.warn(
    `Def9: the admin isn't built, so ${path} answers 404. Run def9 build.`
  )
  return undefined
}

/** Tells `def9 develop` what it needs to serve the admin of the app it started. */
export async function announceAdmin(
  config: AppConfig,
  appRoot: string,
  address: string
) {
  if (!adminEnv.values().DEF9_ADMIN_DEV_URL || !process.send) return
  const admin = await prepareAdmin(config, appRoot)
  if (!admin) return
  const { path, options, entries } = admin
  process.send({ type: "def9:admin", address, path, options, entries })
}
