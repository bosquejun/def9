import { z } from "zod"

import type { AppConfig } from "../../app/config.ts"
import { installedModule } from "../../app/config.ts"
import { findAdminSources } from "../../app/admin.ts"
import {
  moduleSchema,
  type Module,
  type ModuleOptions,
} from "../../contract/module.ts"
import type { UseService } from "../services.ts"

/** A module's admin screens: the source file its `admin` loader imports. */
export type AdminEntry = { id: string; file: string }

export type AdminAppContext<Definition extends Module = Module> = {
  /** The options the app installed the admin module with. */
  options: ModuleOptions<Definition>
  /** The installed modules with admin screens, in the config's order. */
  entries: readonly AdminEntry[]
  /**
   * Whether a module provides tenants, such as organizations. A page can then
   * belong to one, and shows its name and logo rather than the app's.
   */
  tenants: boolean
  /** The app's own folder. */
  appRoot: string
  /** A folder for generated source files, inside the app. */
  workDir: string
}

/** Builds and serves the app that shows every module's admin screens. */
export type AdminApp<Definition extends Module = Module> = {
  /** Where the admin is served, such as /admin. */
  path(options: ModuleOptions<Definition>): string
  /**
   * Whether the app builds and serves the admin. Defaults to true. When false,
   * the module's operations and stored settings still work.
   */
  enabled?(options: ModuleOptions<Definition>): boolean
  /** Writes the browser files, with an index.html, to `outDir`. */
  build(
    context: AdminAppContext<Definition> & { outDir: string }
  ): Promise<void>
  /**
   * Serves the admin with hot reload, on any free port unless told which. It
   * forwards API calls to `apiUrl`, when there is one.
   */
  develop(
    context: AdminAppContext<Definition> & { port?: number; apiUrl?: string }
  ): Promise<{ url: string; close(): Promise<void> }>
  /**
   * The random ID the app reports Def9's usage data under, or undefined unless
   * its admin agreed to share it. Without this, the app shows a notice instead.
   */
  usageReporter?(
    use: UseService<Definition, "module">
  ): Promise<string | undefined>
}

const callback = z.custom<(...input: never[]) => unknown>(
  (value) => typeof value === "function",
  "Expected a function"
)
const adminAppSchema = z
  .strictObject({
    path: callback,
    enabled: callback.optional(),
    build: callback,
    develop: callback,
    usageReporter: callback.optional(),
  })
  .describe("App that shows every module's admin screens.")

/**
 * Declares how a module builds and serves the admin. Default-export it from
 * the file the module's `adminApp` loader imports, and import the bundler
 * inside `build` and `develop`, because a running app only needs `path`.
 */
export function defineAdminApp<const Definition extends Module>(
  module: Definition,
  app: AdminApp<NoInfer<Definition>>
) {
  moduleSchema.parse(module)
  adminAppSchema.parse(app)
  return Object.freeze({ module, app })
}

const pathSchema = z
  .string()
  .regex(
    /^(?:\/[A-Za-z0-9_-]+)+$/,
    "Expected an absolute path with static segments, such as /admin"
  )
  .refine(
    (path) => path !== "/api" && !path.startsWith("/api/"),
    "The admin can't be under /api, which serves the modules"
  )

/**
 * Loads the installed admin app, even one that is turned off. Use
 * loadEnabledAdmin() to build, serve or link to it.
 */
export async function loadAdminApp(config: AppConfig) {
  const [source] = findAdminSources(config.modules)
  if (!source) return undefined
  const installed = config.modules
    .map(installedModule)
    .find(({ module }) => module === source)
  try {
    const { default: loaded } = z
      .object({
        default: z.object({
          module: z.custom<Module>(
            (value) => value === source,
            `Expected an admin app for module ${source.id}`
          ),
          app: adminAppSchema,
        }),
      })
      .parse(await source.adminApp?.())
    const app = loaded.app as unknown as AdminApp
    const options = installed?.options as ModuleOptions<Module>
    return {
      module: source,
      app,
      options,
      path: pathSchema.parse(app.path(options)),
    }
  } catch (error) {
    throw new Error(`Failed to load the admin app of ${source.id}`, {
      cause: error,
    })
  }
}

/** Loads the admin the app serves, or returns undefined in a headless app. */
export async function loadEnabledAdmin(config: AppConfig) {
  const admin = await loadAdminApp(config)
  return admin && (admin.app.enabled?.(admin.options) ?? true)
    ? admin
    : undefined
}
