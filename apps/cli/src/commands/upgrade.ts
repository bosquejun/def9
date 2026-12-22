import { execFile } from "node:child_process"
import { existsSync } from "node:fs"
import { readFile, writeFile } from "node:fs/promises"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"

import semver from "semver"
import { z } from "zod"

import { refreshAgentsFile } from "../init/agents.ts"
import { findPackageManager, readPackage } from "../init/project.ts"
import { commandHeading, status } from "../progress.ts"
import { inspectVersions, officialPackages } from "../versions.ts"
import { commandLine, startChild } from "./child-process.ts"

const releases = "https://github.com/bosquejun/def9/releases"

/** Turns a version or tag into the version npm has for it. */
async function findRelease(target: string) {
  if (!/^[\w.-]+$/.test(target))
    throw new Error("Give a version such as 0.2.0, or an npm tag.")
  let version: unknown
  try {
    const shell = process.platform === "win32"
    const args = ["view", `@def9/core@${target}`, "version", "--json"]
    const { stdout } = await promisify(execFile)(
      ...commandLine("npm", args, shell),
      { shell }
    )
    version = JSON.parse(stdout || "null")
  } catch (cause) {
    throw new Error(
      `npm could not find @def9/core@${target}. Check the version and your connection.`,
      { cause }
    )
  }
  if (typeof version !== "string" || !semver.valid(version))
    throw new Error(`npm has no single version for @def9/core@${target}.`)
  return version
}

/** Keeps how the app pins its packages. Ranges on local files stay as they are. */
function moveRange(range: string, version: string) {
  if (!semver.validRange(range)) return undefined
  if (semver.valid(range)) return version
  return (range.startsWith("~") ? "~" : "^") + version
}

const lockSchema = z.looseObject({
  packages: z.record(z.string(), z.unknown()),
})

/**
 * Forgets the Def9 versions npm has locked, and nothing else. npm compares
 * each new package with the locked ones and refuses to move them together.
 * Returns what puts the lockfile back.
 */
async function unlockPackages() {
  let directory = resolve(".")
  while (!existsSync(join(directory, "package-lock.json"))) {
    const parent = dirname(directory)
    if (existsSync(join(directory, ".git")) || parent === directory) return
    directory = parent
  }
  const file = join(directory, "package-lock.json")
  const text = await readFile(file, "utf8")
  const lock = lockSchema.safeParse(JSON.parse(text))
  if (!lock.success) return
  for (const path of Object.keys(lock.data.packages)) {
    const name = path.split("node_modules/").at(-1)
    if (path.includes("node_modules/") && officialPackages.includes(name ?? ""))
      delete lock.data.packages[path]
  }
  await writeFile(file, `${JSON.stringify(lock.data, null, 2)}\n`)
  return () => writeFile(file, text)
}

/**
 * Writes every range before installing once, because moving one package at a
 * time leaves the others asking for a version that is no longer there.
 */
export async function upgrade(target: string) {
  commandHeading("Upgrade", "Move Def9's packages to one version")
  const project = await readPackage()
  if (!project)
    throw new Error(
      "Run def9 upgrade from the app's root, next to package.json."
    )
  const version = await findRelease(target)

  const before = await inspectVersions()
  const newer = before.packages.find((entry) =>
    semver.gt(entry.version, version)
  )
  if (newer)
    throw new Error(
      `${newer.name} ${newer.version} is newer than ${version}. Def9 only moves forward, because a database can't undo its migrations.`
    )

  const next = structuredClone(project.data)
  const changes: string[] = []
  let found = false
  for (const group of [next.dependencies, next.devDependencies]) {
    for (const [name, range] of Object.entries(group ?? {})) {
      if (!group || !officialPackages.includes(name)) continue
      found = true
      const moved = moveRange(range, version)
      if (!moved) status(`Kept ${name} at ${range}`, "warning")
      else if (moved !== range) {
        group[name] = moved
        changes.push(`${name} ${range} to ${moved}`)
      }
    }
  }
  if (!found)
    throw new Error("This project has no Def9 packages. Run def9 init first.")
  const current = before.packages.every((entry) => entry.version === version)
  const manager = await findPackageManager()
  if (!changes.length && current && !before.problems.length) {
    await refreshAgentsFile(manager)
    status(`Every Def9 package is already at ${version}.`, "done")
    return
  }

  if (changes.length) {
    const indent = /^([ \t]+)"/m.exec(project.text)?.[1] ?? 2
    await writeFile("package.json", `${JSON.stringify(next, null, indent)}\n`)
  }
  const relock = manager === "npm" ? await unlockPackages() : undefined
  for (const change of changes) status(change)
  status(`Running ${manager} install`)
  const { code } = await startChild(manager, ["install"], {
    shell: process.platform === "win32",
  }).exited
  if (code !== 0) {
    await writeFile("package.json", project.text)
    await relock?.()
    throw new Error(
      `${manager} could not install Def9 ${version}, so package.json and the lockfile are back as they were. Fix the problem above and run the command again.`
    )
  }

  await refreshAgentsFile(manager)
  const { problems } = await inspectVersions()
  for (const problem of problems) status(problem, "warning")
  status(`Def9 is at ${version}.`, problems.length ? "warning" : "done")
  process.stdout.write(
    `\nRead what changed at ${releases}. Then run def9 check, and def9 migrate to update the database.\n`
  )
}
