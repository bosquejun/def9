// Asks npm which packages have a Def9 keyword, and what each one says.
import semver from "semver"
import { z } from "zod"

import type { Release } from "../../src/lib/directory.ts"
import { packageName } from "./schemas.ts"

const registry = "https://registry.npmjs.org"

async function ask(address: string, get: typeof fetch): Promise<unknown> {
  const response = await get(address, { signal: AbortSignal.timeout(15_000) })
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`npm answered ${response.status}`)
  return response.json()
}

/** Runs a few at a time, because npm refuses too many at once. */
export async function inBatches<T>(
  items: readonly T[],
  run: (item: T) => Promise<void>
) {
  for (let at = 0; at < items.length; at += 10)
    await Promise.all(items.slice(at, at + 10).map(run))
}

const searchSchema = z.object({
  total: z.number(),
  objects: z.array(z.object({ package: z.object({ name: z.string() }) })),
})

/** The packages by other authors that have a keyword. */
export async function searchKeyword(word: string, get: typeof fetch = fetch) {
  const names = new Set<string>()
  const size = 250
  for (let from = 0; ; from += size) {
    const { objects, total } = searchSchema.parse(
      await ask(
        `${registry}/-/v1/search?text=keywords:${word}&size=${size}&from=${from}`,
        get
      )
    )
    for (const { package: found } of objects)
      if (packageName.safeParse(found.name).success) names.add(found.name)
    if (!objects.length || from + size >= total) return names
  }
}

/** The newest version of a package, with only the shape checked. */
const manifestSchema = z.looseObject({
  version: z.string(),
  deprecated: z.unknown().optional(),
  peerDependencies: z.record(z.string(), z.string()).optional(),
})

const documentSchema = z.object({
  "dist-tags": z.object({ latest: z.string() }),
  versions: z.record(z.string(), z.unknown()),
  time: z.record(z.string(), z.unknown()),
  maintainers: z.array(z.object({ name: z.string() })).default([]),
  readme: z.string().default(""),
})

/** What npm knows about a package, or nothing when it has no such package. */
export async function readPackage(name: string, get: typeof fetch = fetch) {
  const { data } = documentSchema.safeParse(
    await ask(`${registry}/${name.replace("/", "%2f")}`, get)
  )
  // npm keeps an empty document for a package that was taken down.
  if (!data) return undefined
  const { latest } = data["dist-tags"]
  const manifest = manifestSchema.safeParse(data.versions[latest])
  if (!manifest.success) return undefined
  return {
    manifest: manifest.data,
    created: z.iso.datetime().safeParse(data.time.created).data,
    released: z.iso.datetime().safeParse(data.time[latest]).data,
    publisher: data.maintainers[0]?.name,
    readme: data.readme,
  }
}

export type NpmPackage = NonNullable<Awaited<ReturnType<typeof readPackage>>>

/** The newest release of a package, as the directory shows it. */
export function releaseOf({ manifest, released }: NpmPackage): Release {
  const range = manifest.peerDependencies?.["@def9/core"]
  return {
    version: manifest.version,
    released,
    // It ends up on a page, so only a real range gets through.
    def9: range && semver.validRange(range) ? range : undefined,
    deprecated: Boolean(manifest.deprecated),
  }
}

/**
 * The newest release of each package. When npm doesn't answer, a package goes
 * without it and the site still builds.
 */
export async function readReleases(
  names: readonly string[],
  get: typeof fetch = fetch
) {
  const releases: Record<string, Release> = {}
  await inBatches(names, async (name) => {
    try {
      const found = await readPackage(name, get)
      if (found) releases[name] = releaseOf(found)
    } catch (error) {
      console.warn(`No release for ${name}: ${String(error)}`)
    }
  })
  return releases
}

const year = 365 * 24 * 60 * 60 * 1000

/** What to warn people about before they install a package, if anything. */
export function warningOf(
  release: Release | undefined,
  /** The newest version of Def9 on npm. */
  current: string | undefined,
  now = Date.now()
) {
  if (!release) return undefined
  if (release.deprecated) return "Deprecated"
  if (release.def9 && current && !semver.satisfies(current, release.def9))
    return "Doesn’t support the current Def9"
  if (release.released && now - Date.parse(release.released) > year)
    return "No release in a year"
  return undefined
}
