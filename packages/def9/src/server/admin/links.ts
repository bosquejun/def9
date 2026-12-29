import { adminEnv } from "../../app/admin.ts"
import type { AppConfig } from "../../app/config.ts"
import { appEnv } from "../../app/env.ts"
import { loadEnabledAdmin } from "./app.ts"

/** Where the app's admin is, for a module that points someone to a page in it. */
export type AdminLinks = {
  /**
   * The address of a page in the admin, such as /auth/setup. It's only a path
   * when the app doesn't know its public address.
   */
  link(page: string): string
  /** Set while `def9 develop` runs the app. */
  develop?: {
    /** A secret that stays the same when the app restarts during the run. */
    token: string
    /** Opens a link to the admin in the browser, once in each run. */
    open(link: string): void
  }
}

/** Finds the admin's address, or returns undefined in a headless app. */
export async function findAdminLinks(
  config: AppConfig
): Promise<AdminLinks | undefined> {
  const admin = await loadEnabledAdmin(config)
  if (!admin) return undefined
  const { DEF9_ADMIN_DEV_URL: devUrl, DEF9_ADMIN_DEV_TOKEN: token } =
    adminEnv.values()
  const base = devUrl ?? config.url ?? appEnv.values().DEF9_APP_URL ?? ""
  return {
    link: (page) => `${base.replace(/\/+$/, "")}${admin.path}${page}`,
    ...(devUrl &&
      token && {
        develop: {
          token,
          open(url) {
            process.send?.({ type: "def9:open", url })
          },
        },
      }),
  }
}
