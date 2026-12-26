import { readFileSync } from "node:fs"
import { join } from "node:path"

import type { DirectoryPackage } from "./directory.ts"
import { githubUrl, siteUrl } from "./shared.ts"

/**
 * How to use one of Def9's own packages, from its README. The rest of a README
 * repeats what the package's page in the directory says already. Another
 * author's stays on npm, since this site can't answer for what it says.
 */
export function usageOf({ id, official, source }: DirectoryPackage) {
  if (!official) return
  const folder = source.replace(`${githubUrl}/tree/main/`, "")
  const file = join(process.cwd(), "../..", folder, "README.md")
  const [, usage] =
    /^## Use it\n(.*?)(?=^## )/ms.exec(readFileSync(file, "utf8")) ?? []
  if (!usage) throw new Error(`Say how to use ${id} in its README`)
  return usage.replaceAll(`](${siteUrl}/`, "](/").trim()
}
