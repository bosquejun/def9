// The packages a Def9 app installs, packed as npm would receive them.
import { execFile } from "node:child_process"
import { readFileSync } from "node:fs"
import { join } from "node:path"
import { fileURLToPath } from "node:url"
import { promisify } from "node:util"

const root = fileURLToPath(new URL("../", import.meta.url))

export const packages = [
  "apps/cli",
  "packages/def9",
  "packages/http",
  "packages/client",
  "packages/frameworks/fastify",
  "packages/databases/sqlite",
  "packages/modules/auth",
  "packages/modules/feedback",
  "packages/modules/organizations",
  "packages/modules/admin",
  "packages/ui",
  "packages/admin-kit",
].map((folder) => {
  const cwd = join(root, folder)
  const manifest = JSON.parse(readFileSync(join(cwd, "package.json"), "utf8"))
  return { cwd, manifest }
})

/** Packs a built package into a folder and returns the archive's path. */
export async function pack({ cwd, manifest: { name, version } }, destination) {
  await promisify(execFile)(
    "bun",
    ["pm", "pack", "--ignore-scripts", "--destination", destination],
    { cwd }
  )
  const file = name.replace("@", "").replace("/", "-")
  return join(destination, `${file}-${version}.tgz`)
}
