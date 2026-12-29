import { existsSync } from "node:fs"
import { dirname, join, resolve } from "node:path"

import { z } from "zod"

import { installedModule, type AppConfig } from "../../app/config.ts"
import type { Logger } from "../../app/logger.ts"
import {
  isUnder,
  siteEnv,
  siteSchema,
  type Site,
  type SiteMount,
} from "../../app/site.ts"
import { loadEnabledAdmin } from "../admin/app.ts"
import { findImportedFile, sourceOf } from "../source-files.ts"
import { serveSites } from "./develop.ts"

type LoadedSite = {
  id: string
  site: Site
  load: () => Promise<unknown>
}

const outDirOf = (appRoot: string, id: string) =>
  join(appRoot, "dist", "sites", id)
const workDirOf = (appRoot: string, id: string) =>
  join(appRoot, "dist", ".sites", id)

/** Loads the installed modules' sites, and refuses two at one address. */
async function loadSites(config: AppConfig) {
  const sites: LoadedSite[] = []
  for (const entry of config.modules) {
    const { id, site: load } = installedModule(entry).module
    if (!load) continue
    try {
      const { default: site } = z
        .object({ default: siteSchema })
        .parse(await load())
      sites.push({ id, site, load })
    } catch (error) {
      throw new Error(`Failed to load the site of module ${id}`, {
        cause: error,
      })
    }
  }
  const adminPath = sites.length
    ? (await loadEnabledAdmin(config))?.path
    : undefined
  const owners = new Map<string, string>()
  for (const { id, site } of sites) {
    const owner = owners.get(site.path)
    if (owner) {
      throw new Error(
        `Modules ${owner} and ${id} both have a site at ${site.path}. Give one another path.`
      )
    }
    owners.set(site.path, id)
    if (adminPath && isUnder(site.path, adminPath)) {
      throw new Error(
        `The site of module ${id} is at ${site.path}, which belongs to the admin. Move one with its path option.`
      )
    }
  }
  return { sites, adminPath }
}

/** Loads the sites with the folders their source files are in. */
async function locateSites(config: AppConfig, appRoot: string) {
  const { sites, adminPath } = await loadSites(config)
  const located = []
  for (const { id, site, load } of sites) {
    const file = sourceOf(
      appRoot,
      await findImportedFile(id, load, { loader: "site", found: "site" })
    )
    located.push({
      id,
      site,
      path: site.path,
      root: resolve(dirname(file), site.root),
      workDir: workDirOf(appRoot, id),
    })
  }
  return { sites: located, adminPath }
}

/** Bundles every module's site for the browser, and returns their paths. */
export async function buildSites(config: AppConfig, appRoot = process.cwd()) {
  const { sites } = await locateSites(config, appRoot)
  for (const { id, site, ...context } of sites) {
    try {
      await site.build({ ...context, outDir: outDirOf(appRoot, id) })
    } catch (error) {
      throw new Error(`Could not build the site of module ${id}`, {
        cause: error,
      })
    }
  }
  return sites.map(({ path }) => path)
}

/** Serves every module's site with hot reload, for `def9 develop`. */
export async function developSites(
  config: AppConfig,
  server: { port: number; apiUrl: string },
  appRoot = process.cwd()
) {
  const { sites, adminPath } = await locateSites(config, appRoot)
  return serveSites(sites, {
    ...server,
    reserved: adminPath ? [adminPath] : [],
  })
}

/** Finds what the host serves for each site. */
export async function mountSites(
  config: AppConfig,
  appRoot: string,
  logger: Logger
): Promise<SiteMount[]> {
  const { sites } = await loadSites(config)
  const redirect = siteEnv.values().DEF9_SITE_DEV_URL
  return sites.flatMap(({ id, site: { path, allow } }): SiteMount[] => {
    if (redirect) return [{ path, allow, redirect }]
    const directory = outDirOf(appRoot, id)
    if (existsSync(join(directory, "index.html"))) {
      return [{ path, allow, directory }]
    }
    logger.warn(
      `Def9: the site of module ${id} isn't built, so ${path} answers 404. Run def9 build.`
    )
    return []
  })
}

/** Tells `def9 develop` which sites the app it started has. */
export async function announceSites(
  config: AppConfig,
  appRoot: string,
  address: string
) {
  if (!siteEnv.values().DEF9_SITE_DEV_URL || !process.send) return
  const { sites } = await locateSites(config, appRoot)
  process.send({
    type: "def9:sites",
    address,
    sites: sites.map(({ id, path, root }) => ({ id, path, root })),
  })
}
