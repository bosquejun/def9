import { AsyncLocalStorage } from "node:async_hooks"
import { existsSync } from "node:fs"
import { relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { installedModule, type AppConfig } from "../../app/config.ts"
import type { Module } from "../../contract/module.ts"
import type { AdminEntry } from "./app.ts"

/** Set while a module's `admin` loader runs, and in nothing else. */
const loading = new AsyncLocalStorage<true>()

/**
 * Finds the file a module's `admin` loader imports, without running it. The
 * file is browser code, and a bundler needs its path rather than its exports.
 */
async function findImportedFile({ id, admin }: Module) {
  const { registerHooks } = await import("node:module")
  if (typeof registerHooks !== "function") {
    throw new Error(
      "Building the admin needs Node 24 or newer. Run the def9 command with Node."
    )
  }
  let url: string | undefined
  const hooks = registerHooks({
    resolve(specifier, context, next) {
      // The hook sees every import in the process. A server that runs already,
      // such as next dev, loads its own files meanwhile and must get them.
      if (!loading.getStore()) return next(specifier, context)
      url ??= next(specifier, context).url
      return {
        url: "data:text/javascript,",
        format: "module",
        shortCircuit: true,
      }
    },
  })
  try {
    await loading.run(true, async () => admin?.())
  } catch (error) {
    throw new Error(`Could not find the admin screens of module ${id}`, {
      cause: error,
    })
  } finally {
    hooks.deregister()
  }
  if (!url?.startsWith("file:")) {
    throw new Error(
      `The admin loader of module ${id} must import a file, as () => import("./admin/index.ts")`
    )
  }
  return fileURLToPath(url)
}

/**
 * The app's own files are read from `src/`, so an edit shows up without
 * compiling. Installed packages only ship compiled files.
 */
function sourceOf(appRoot: string, file: string) {
  const path = relative(resolve(appRoot, "dist"), file)
  if (path.startsWith("..") || resolve(path) === path) return file
  const base = resolve(appRoot, "src", path.replace(/\.js$/, ""))
  return (
    [`${base}.ts`, `${base}.tsx`].find((source) => existsSync(source)) ?? file
  )
}

/** Lists every installed module with admin screens and the file each is in, whether or not the app shows them. */
export async function findAdminScreens(
  config: AppConfig,
  appRoot: string,
  hidden: ReadonlySet<string> = new Set()
) {
  const screens: AdminEntry[] = []
  for (const entry of config.modules) {
    const { module } = installedModule(entry)
    if (!module.admin || hidden.has(module.id)) continue
    const file = sourceOf(appRoot, await findImportedFile(module))
    screens.push({ id: module.id, file: file.split(sep).join("/") })
  }
  return screens
}

/** Lists the screens the admin shows, and refuses an admin that nobody could sign in to. */
export async function findAdminEntries(config: AppConfig, appRoot: string) {
  const hidden = new Set<string>()
  for (const entry of config.modules) {
    const { module, providesAuth } = installedModule(entry)
    if ("module" in entry && entry.admin === false) hidden.add(module.id)
    if (providesAuth && (!module.admin || hidden.has(module.id))) {
      throw new Error(
        `Nobody could sign in to the admin: module ${module.id} provides auth but no admin screens. Give it an admin loader with an account, or remove the admin module.`
      )
    }
  }
  return findAdminScreens(config, appRoot, hidden)
}
