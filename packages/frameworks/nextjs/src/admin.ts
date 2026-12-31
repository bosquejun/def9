import {
  existsSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { dirname, join, relative, sep } from "node:path"

import {
  buildAdmin,
  developAdmin,
  findAdminPath,
  type AppConfig,
} from "@def9/core/server"
import { pageHeaders } from "@def9/http"
import type { NextConfig } from "next"

type Headers = Awaited<ReturnType<NonNullable<NextConfig["headers"]>>>
type Rewrites = Exclude<
  Awaited<ReturnType<NonNullable<NextConfig["rewrites"]>>>,
  unknown[]
>
type Rewrite = NonNullable<Rewrites["beforeFiles"]>[number]
type Routes = {
  headers: Headers
  beforeFiles: Rewrite[]
  afterFiles: Rewrite[]
}

/** Next.js refuses an address pattern above 4096 characters. */
const longestPattern = 3000
/** Keeps the built files out of Git, and tells them from the app's own. */
const marker = "# Def9 builds the admin into this folder, and replaces it.\n*\n"

function filesIn(folder: string) {
  if (!existsSync(folder)) return []
  return readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(folder, join(entry.parentPath, entry.name)))
    .map((file) => file.split(sep).join("/"))
}

/**
 * Removes the admins that earlier builds left in `public`. Next.js serves
 * whatever is there, also after the app turned its admin off or moved it.
 */
function removeOldAdmins(root: string, current?: string) {
  const folder = join(root, "public")
  for (const file of filesIn(folder)) {
    if (file !== ".gitignore" && !file.endsWith("/.gitignore")) continue
    const built = dirname(join(folder, file))
    if (built === folder || built === current) continue
    if (readFileSync(join(folder, file), "utf8") !== marker) continue
    rmSync(built, { recursive: true, force: true })
  }
}

/** Finds a page or Route Handler of the app at the admin's path or below it. */
function pageAt(root: string, path: string) {
  for (const folder of ["app", "src/app", "pages", "src/pages"]) {
    const routes = folder.endsWith("app")
    for (const file of filesIn(join(root, folder))) {
      if (routes && !/(^|\/)(page|route)\.[^/]+$/.test(file)) continue
      const segments = file.replace(/\.[^/]+$/, "").split("/")
      if (routes || segments.at(-1) === "index") segments.pop()
      // Neither a (group) nor a @slot is part of the address.
      const visible = segments.filter((name) => !/^(\(.*\)|@.*)$/.test(name))
      const route = `/${visible.join("/")}`
      if (route === path || route.startsWith(`${path}/`)) {
        return `${folder}/${file}`
      }
    }
  }
  return undefined
}

/** Refuses an app that answers at the admin's path itself. */
function requireFreePath(root: string, path: string, outDir: string) {
  const page = pageAt(root, path)
  const taken =
    page ??
    (existsSync(outDir) &&
    !(
      existsSync(join(outDir, ".gitignore")) &&
      readFileSync(join(outDir, ".gitignore"), "utf8") === marker
    )
      ? relative(root, outDir).split(sep).join("/")
      : undefined)
  if (!taken) return
  throw new Error(
    `The admin goes to ${path}, but this app has ${taken}. Move that, or give the admin another path, such as admin({ path: "/manage" }).`
  )
}

/** Says so when the app's proxy.ts seems to run in front of the admin. */
function warnAboutProxy(root: string, path: string) {
  const file = ["proxy", "middleware"]
    .flatMap((name) => [name, `src/${name}`])
    .flatMap((name) =>
      ["ts", "js", "mts", "mjs"].map((end) => `${name}.${end}`)
    )
    .find((name) => existsSync(join(root, name)))
  if (!file) return
  if (readFileSync(join(root, file), "utf8").includes(path.slice(1))) return
  console.warn(
    `Def9: ${file} also runs for the admin, and can change its headers or send it elsewhere. Leave it out in that file: export const config = { matcher: "/((?!${path.slice(1)}(?:/|$)).*)" }`
  )
}

function escapeName(name: string) {
  return name.replace(/[\\^$.*+?()[\]{}|:/-]/g, "\\$&")
}

/**
 * One pattern for many files. Naming them means that a file which isn't there
 * never gets a header that keeps the answer for a year.
 */
function patternsFor(folder: string, names: readonly string[]) {
  const patterns: string[] = []
  let group: string[] = []
  const flush = () => {
    if (group.length) patterns.push(`${folder}/:file(${group.join("|")})`)
    group = []
  }
  for (const name of names.map(escapeName)) {
    if (group.join("|").length + name.length > longestPattern) flush()
    group.push(name)
  }
  flush()
  return patterns
}

const listOf = (headers: Record<string, string>) =>
  Object.entries(headers).map(([key, value]) => ({ key, value }))

async function build(config: AppConfig, root: string, workDir: string) {
  const path = await findAdminPath(config)
  const outDir = path && join(root, "public", path)
  removeOldAdmins(root, outDir)
  if (!path || !outDir) return undefined
  requireFreePath(root, path, outDir)
  await buildAdmin(config, root, { outDir, workDir: join(workDir, "build") })
  writeFileSync(join(outDir, ".gitignore"), marker)
  const page = `${path}/index.html`
  return {
    headers: [
      {
        source: `${path}/:path*`,
        headers: listOf({ ...pageHeaders, "cache-control": "no-cache" }),
      },
      // Names under assets/ contain a hash of the file.
      ...patternsFor(`${path}/assets`, filesIn(join(outDir, "assets"))).map(
        (source) => ({
          source,
          headers: listOf({
            "cache-control": "public, max-age=31536000, immutable",
          }),
        })
      ),
    ],
    beforeFiles: [],
    // The admin's own router handles every address that isn't a file.
    afterFiles: [
      { source: path, destination: page },
      { source: `${path}/:path((?!assets/).*)`, destination: page },
    ],
  } satisfies Routes
}

async function develop(config: AppConfig, root: string, workDir: string) {
  const path = await findAdminPath(config)
  if (!path) {
    removeOldAdmins(root)
    return undefined
  }
  requireFreePath(root, path, join(root, "public", path))
  warnAboutProxy(root, path)
  const { url } = await developAdmin(config, {}, root, {
    workDir: join(workDir, "dev"),
  })
  return {
    headers: [],
    // Before the files, or an earlier build in `public` would answer.
    beforeFiles: [
      { source: path, destination: url },
      { source: `${path}/:path*`, destination: `${url}:path*` },
    ],
    afterFiles: [],
  } satisfies Routes
}

/**
 * Serves the admin from the app: ready-built files after `next build`, and
 * Vite's server with hot reload in `next dev`. Next.js asks for headers and
 * rewrites only when it builds or develops an app, and once, so that's when
 * this runs. A built app has both in its manifest.
 */
export function adminRoutes(
  config: AppConfig,
  nextConfig: NextConfig,
  { root, developing }: { root: string; developing: boolean }
): Pick<NextConfig, "headers" | "rewrites"> {
  let started: Promise<Routes | undefined> | undefined
  const routes = () =>
    (started ??= (developing ? develop : build)(
      config,
      root,
      join(root, nextConfig.distDir ?? ".next", "cache/def9-admin")
    ).then((found) => {
      if (found && nextConfig.basePath) {
        throw new Error(
          "The admin doesn't work with basePath yet. Remove basePath from next.config.ts, or the admin module from def9.config.ts."
        )
      }
      return found
    }))
  return {
    async headers() {
      const own = (await nextConfig.headers?.()) ?? []
      // The last one wins, so the app's headers for every page don't reach
      // the admin.
      return [...own, ...((await routes())?.headers ?? [])]
    },
    async rewrites() {
      const own = (await nextConfig.rewrites?.()) ?? []
      const { beforeFiles, afterFiles, fallback } = Array.isArray(own)
        ? { afterFiles: own }
        : own
      const found = await routes()
      return {
        beforeFiles: [...(found?.beforeFiles ?? []), ...(beforeFiles ?? [])],
        afterFiles: [...(found?.afterFiles ?? []), ...(afterFiles ?? [])],
        fallback: fallback ?? [],
      }
    },
  }
}
