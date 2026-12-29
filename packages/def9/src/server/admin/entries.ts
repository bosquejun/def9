import { sep } from "node:path"

import { installedModule, type AppConfig } from "../../app/config.ts"
import { findImportedFile, sourceOf } from "../source-files.ts"
import type { AdminEntry } from "./app.ts"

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
    const file = sourceOf(
      appRoot,
      await findImportedFile(module.id, module.admin, {
        loader: "admin",
        found: "admin screens",
      })
    )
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
