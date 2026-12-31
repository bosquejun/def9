import { existsSync, readFileSync, realpathSync } from "node:fs"
import { createRequire } from "node:module"
import { basename, join, relative, sep } from "node:path"
import { pathToFileURL } from "node:url"

import type { AppConfig } from "@def9/core/server"
import type { NextConfig } from "next"
import { z } from "zod"

import { adminRoutes } from "./admin.ts"

type TurbopackRules = NonNullable<NonNullable<NextConfig["turbopack"]>["rules"]>
type ScreenRule = Exclude<TurbopackRules[string], unknown[]>

/** What the browser needs, or what has to be part of Next.js's own bundle. */
const bundled = new Set([
  "@def9/nextjs",
  "@def9/client",
  "@def9/ui",
  "@def9/admin-kit",
])

const manifestSchema = z.looseObject({
  name: z.string().optional(),
  def9: z.unknown().optional(),
  dependencies: z.record(z.string(), z.string()).default({}),
  peerDependencies: z.record(z.string(), z.string()).default({}),
})

function readManifest(folder: string) {
  const file = join(folder, "package.json")
  if (!existsSync(file)) return undefined
  return manifestSchema.parse(JSON.parse(readFileSync(file, "utf8")))
}

/** Finds an installed package's folder the way Node does, without its `exports`. */
function packageFolder(name: string, from: string) {
  const paths = createRequire(join(from, "noop.js")).resolve.paths(name) ?? []
  return paths
    .map((path) => join(path, name))
    .find((folder) => existsSync(join(folder, "package.json")))
}

/**
 * Def9's packages, and modules that others publish for it. They have to load
 * from node_modules, once, instead of being copied into Next.js's bundles.
 */
export function serverPackages(root: string) {
  const found = new Set<string>()
  const seen = new Set<string>()
  function visit(folder: string) {
    const manifest = readManifest(folder)
    if (!manifest || seen.has(folder)) return
    seen.add(folder)
    for (const name of Object.keys({
      ...manifest.dependencies,
      ...manifest.peerDependencies,
    })) {
      const location = packageFolder(name, folder)
      if (!location) continue
      const official = name.startsWith("@def9/")
      if (!official && readManifest(location)?.def9 === undefined) continue
      if (!bundled.has(name)) found.add(name)
      visit(location)
    }
  }
  visit(root)
  return [...found].sort()
}

async function loadConfig(root: string) {
  const file = ["src/def9.config.ts", "def9.config.ts"]
    .map((name) => join(root, name))
    .find((path) => existsSync(path))
  if (!file) {
    throw new Error(
      "withDef9() found no src/def9.config.ts or def9.config.ts in this project."
    )
  }
  const url = pathToFileURL(file).href
  const loaded = (await import(/* turbopackIgnore: true */ url)) as {
    default?: AppConfig
  }
  if (!loaded.default) {
    throw new Error(`${relative(root, file)} needs a default export`)
  }
  return loaded.default
}

/**
 * Next.js follows a module's `admin` loader and would compile its screens for
 * the server, where they fail. One rule for each file leaves them out.
 */
async function screenRules(config: AppConfig, root: string) {
  const { findAdminScreens } = await import("@def9/core/server")
  const screens = await findAdminScreens(config, root)
  const rules: Record<string, ScreenRule[]> = {}
  for (const { file } of screens) {
    // An installed module stays out of the bundle, and its screens with it. A
    // monorepo's own packages are linked, and Next.js compiles those.
    const path = realpathSync(file).split(sep).join("/")
    if (path.includes("/node_modules/")) continue
    // Turbopack knows a file by its path inside the repository, wherever that
    // starts, so this compares the end of it that app and module don't share.
    const end = relative(root, path)
      .split(sep)
      .filter((part) => part !== "..")
      .join("/")
      .replace(/[\\^$.*+?()[\]{}|]/g, "\\$&")
    ;(rules[basename(path)] ??= []).push({
      condition: { path: new RegExp(`(^|/)${end}$`) },
      loaders: ["@def9/nextjs/empty-loader"],
      as: "*.js",
    })
  }
  return rules
}

/** Adds what Def9 needs to the app's Next.js config. */
export async function extendConfig(
  config: NextConfig,
  phase: string
): Promise<NextConfig> {
  const root = process.cwd()
  const def9Config = await loadConfig(root)
  return {
    ...config,
    ...adminRoutes(def9Config, config, {
      root,
      developing: phase === "phase-development-server",
    }),
    serverExternalPackages: [
      ...new Set([
        ...(config.serverExternalPackages ?? []),
        ...serverPackages(root),
      ]),
    ],
    turbopack: {
      ...config.turbopack,
      rules: {
        ...(await screenRules(def9Config, root)),
        ...config.turbopack?.rules,
      },
    },
  }
}
