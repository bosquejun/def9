// The packages Def9 publishes, packed as npm would receive them.
import { execFile } from "node:child_process"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

import { writeCoreDocs } from "./core-docs.mjs"

const root = fileURLToPath(new URL("../", import.meta.url))

function load(folder) {
  const cwd = join(root, folder)
  const manifest = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"))
  return { cwd, manifest }
}

export const packages = [
  "apps/cli",
  "packages/def9",
  "packages/http",
  "packages/client",
  "packages/telemetry",
  "packages/frameworks/fastify",
  "packages/databases/postgres",
  "packages/databases/sqlite",
  "packages/stores/redis",
  "packages/stores/upstash",
  "packages/modules/auth",
  "packages/modules/organizations",
  "packages/modules/billing",
  "packages/modules/plan-limits",
  "packages/modules/admin",
  "packages/ui",
  "packages/vite",
  "packages/admin-kit",
].map(load)

/**
 * The sample's module. It is never published, so checks install it from its
 * archive, as an app would install a module that someone else wrote.
 */
export const feedback = load("packages/modules/feedback")

/** Registers feedback by hand, because `def9 add` only knows Def9's modules. */
export function registerFeedback(config) {
  const source = readFileSync(config, "utf8")
  const next =
    `import feedback from "${feedback.manifest.name}"\n` +
    source.replace(/(modules: \[[^\]]*?),?(\s*\])/, "$1, feedback()$2")
  if (!next.includes("feedback()")) throw new Error(`No modules in ${config}`)
  writeFileSync(config, next)
}

/** Packs a built package into a folder and returns the archive's path. */
export async function pack(pkg, destination) {
  const { cwd, manifest } = pkg
  const { name, version } = manifest
  if (name === "@def9/core") writeCoreDocs(pkg)
  await promisify(execFile)(
    "bun",
    ["pm", "pack", "--ignore-scripts", "--destination", destination],
    { cwd }
  )
  const file = name.replace("@", "").replace("/", "-")
  return join(destination, `${file}-${version}.tgz`)
}
