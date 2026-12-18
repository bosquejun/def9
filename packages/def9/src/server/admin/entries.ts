import { existsSync } from "node:fs"
import { relative, resolve, sep } from "node:path"
import { fileURLToPath } from "node:url"

import { installedModule, type AppConfig } from "../../app/config.ts"
import type { Module } from "../../contract/module.ts"
import type { AdminEntry } from "./app.ts"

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
      url ??= next(specifier, context).url
      return {
        url: "data:text/javascript,",
        format: "module",
        shortCircuit: true,
      }
    },
  })
  try {
    await admin?.()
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

/** Lists the installed modules with admin screens, and the file each is in. */
export async function findAdminEntries(config: AppConfig, appRoot: string) {
  const entries: AdminEntry[] = []
  for (const entry of config.modules) {
    const { module, providesAuth } = installedModule(entry)
    const included = !("module" in entry && entry.admin === false)
    if (module.admin && included) {
      const file = sourceOf(appRoot, await findImportedFile(module))
      entries.push({ id: module.id, file: file.split(sep).join("/") })
    } else if (providesAuth) {
      throw new Error(
        `Nobody could sign in to the admin: module ${module.id} provides auth but no admin screens. Give it an admin loader with an account, or remove the admin module.`
      )
    }
  }
  return entries
}
