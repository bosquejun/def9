import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"

import { z } from "zod"

const packageManagerSchema = z.enum(["npm", "pnpm", "yarn", "bun"])
export type PackageManager = z.infer<typeof packageManagerSchema>

const versions = z.record(z.string(), z.string()).optional()
const packageSchema = z.looseObject({
  type: z.string().optional(),
  packageManager: z.string().optional(),
  scripts: versions,
  dependencies: versions,
  devDependencies: versions,
})

const lockfiles: Record<string, PackageManager> = {
  "bun.lock": "bun",
  "bun.lockb": "bun",
  "pnpm-lock.yaml": "pnpm",
  "yarn.lock": "yarn",
  "package-lock.json": "npm",
}

export async function readPackage(directory = ".") {
  const file = join(directory, "package.json")
  if (!existsSync(file)) return undefined
  const text = await readFile(file, "utf8")
  let json: unknown
  try {
    json = JSON.parse(text)
  } catch (cause) {
    throw new Error(`${file} is not valid JSON.`, { cause })
  }
  const parsed = packageSchema.safeParse(json)
  if (!parsed.success) {
    throw new Error(`${file} is invalid: ${z.prettifyError(parsed.error)}`)
  }
  // Zod moves the keys it knows to the front, so keep the original's order.
  return { data: json as z.infer<typeof packageSchema>, text }
}

/**
 * Finds the project's package manager from `packageManager` or a lockfile,
 * looking in parent folders too because workspaces keep both at their root.
 * The search ends at the repository's root. Without either, it's the one
 * that ran this command.
 */
export async function findPackageManager(): Promise<PackageManager> {
  let directory = resolve(".")
  while (true) {
    const declared = packageManagerSchema.safeParse(
      (await readPackage(directory))?.data.packageManager?.split("@")[0]
    )
    if (declared.success) return declared.data
    for (const [lockfile, manager] of Object.entries(lockfiles)) {
      if (existsSync(join(directory, lockfile))) return manager
    }
    const parent = dirname(directory)
    if (existsSync(join(directory, ".git")) || parent === directory) break
    directory = parent
  }
  const runner = packageManagerSchema.safeParse(
    process.env.npm_config_user_agent?.split("/")[0]
  )
  return runner.success ? runner.data : "npm"
}

/** How to run the app's own CLI with its package manager. */
export function runDef9(manager: PackageManager) {
  const runner = { npm: "npx", pnpm: "pnpm", yarn: "yarn", bun: "bunx" }[
    manager
  ]
  return `${runner} def9`
}

/** Adds the scripts package.json doesn't have, keeping its indentation. */
export async function addScripts(scripts: Record<string, string>) {
  const current = await readPackage()
  if (!current) throw new Error("package.json is missing.")
  const existing = current.data.scripts ?? {}
  const added = Object.keys(scripts).filter((name) => !(name in existing))
  if (!added.length) return added
  const indent = /^([ \t]+)"/m.exec(current.text)?.[1] ?? 2
  const next = {
    ...current.data,
    scripts: {
      ...existing,
      ...Object.fromEntries(added.map((name) => [name, scripts[name]])),
    },
  }
  await writeFile("package.json", `${JSON.stringify(next, null, indent)}\n`)
  return added
}
