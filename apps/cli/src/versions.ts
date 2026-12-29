import { existsSync, realpathSync } from "node:fs"
import { readFile } from "node:fs/promises"
import { dirname, join, relative } from "node:path"

import semver from "semver"
import { z } from "zod"

/** Every package Def9 publishes. They are released together, at one version. */
export const officialPackages = [
  "@def9/admin",
  "@def9/admin-kit",
  "@def9/auth",
  "@def9/billing",
  "@def9/cli",
  "@def9/client",
  "@def9/core",
  "@def9/fastify",
  "@def9/http",
  "@def9/organizations",
  "@def9/plan-limits",
  "@def9/postgres",
  "@def9/redis",
  "@def9/sqlite",
  "@def9/telemetry",
  "@def9/ui",
  "@def9/upstash",
  "@def9/vite",
]

const ranges = z.record(z.string(), z.string()).default({})
const manifestSchema = z.object({
  version: z.string().default("0.0.0"),
  dependencies: ranges,
  devDependencies: ranges,
  peerDependencies: ranges,
})

async function readManifest(directory: string) {
  const text = await readFile(join(directory, "package.json"), "utf8")
  return manifestSchema.parse(JSON.parse(text))
}

/** Finds a package as Node would, in the nearest node_modules above a folder. */
export function findPackage(name: string, from: string): string | undefined {
  const directory = join(from, "node_modules", name)
  if (existsSync(join(directory, "package.json"))) return directory
  const parent = dirname(from)
  return parent === from ? undefined : findPackage(name, parent)
}

/** The folder a package's link points at, so that each copy counts once. */
function resolvePackage(name: string, from: string) {
  const directory = findPackage(name, from)
  return directory && realpathSync(directory)
}

export type InstalledPackage = {
  name: string
  version: string
  directory: string
}

/**
 * Follows the app's dependencies to every Def9 package it uses. Reports each
 * package that needs another version of one than it gets, and each package
 * that is installed more than once.
 */
export async function inspectVersions(root = process.cwd()) {
  const installed = new Map<string, InstalledPackage>()
  const problems = new Set<string>()
  const visited = new Set<string>()

  async function visit(directory: string, requester?: string) {
    if (visited.has(directory)) return
    visited.add(directory)
    const manifest = await readManifest(directory)
    const needs = {
      // Only the app's own development packages are installed.
      ...(requester ? {} : manifest.devDependencies),
      ...manifest.dependencies,
      ...manifest.peerDependencies,
    }
    for (const [name, range] of Object.entries(needs)) {
      // Another author's module can bring its own copy of Def9 along.
      const found = resolvePackage(name, directory)
      if (!found) continue
      const official = officialPackages.includes(name)
      if (!official && !(await usesDef9(found))) continue
      const { version } = await readManifest(found)
      if (official) {
        installed.set(found, { name, version, directory: found })
        // Ranges such as workspace:* have no version to compare.
        if (
          requester &&
          semver.validRange(range) &&
          !semver.satisfies(version, range, { includePrerelease: true })
        )
          problems.add(
            `${requester} ${manifest.version} needs ${name} ${range}, but ${version} is installed.`
          )
      }
      await visit(found, name)
    }
  }
  await visit(realpathSync(root))

  const packages = [...installed.values()]
  for (const name of officialPackages) {
    const copies = packages.filter((entry) => entry.name === name)
    if (copies.length < 2) continue
    const places = copies.map(
      ({ version, directory }) =>
        `${version} in ${relative(realpathSync(root), directory)}`
    )
    problems.add(
      `${name} is installed ${copies.length} times: ${places.join(", ")}.`
    )
  }
  return { packages, problems: [...problems] }
}

async function usesDef9(directory: string) {
  const { dependencies, peerDependencies } = await readManifest(directory)
  return Object.keys({ ...dependencies, ...peerDependencies }).some((name) =>
    officialPackages.includes(name)
  )
}

/** Whether the CLI and the app's core come from the same series of releases. */
function sameSeries(a: string, b: string) {
  const [older, newer] = semver.sort([a, b])
  return semver.satisfies(newer, `^${older}`, { includePrerelease: true })
}

/** Stops a command before it runs an app whose Def9 packages don't match. */
export async function requireMatchingVersions(cliVersion: string) {
  const { packages, problems } = await inspectVersions()
  const core = packages.find(({ name }) => name === "@def9/core")
  if (core && !sameSeries(core.version, cliVersion))
    problems.push(
      `This is the ${cliVersion} CLI, but @def9/core ${core.version} is installed.`
    )
  if (!problems.length) return
  throw new Error(
    [
      "These Def9 packages don't work together:",
      ...problems.map((problem) => `- ${problem}`),
      "Run npx def9 upgrade to move them all to one version.",
    ].join("\n")
  )
}
