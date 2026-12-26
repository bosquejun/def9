// How often people download each package from npm.
import { z } from "zod"

import { inBatches } from "./npm.ts"

const answerSchema = z.object({ downloads: z.number().int().nonnegative() })

/** One package's downloads in the last month, or nothing if npm has no count. */
async function downloadsOf(name: string, get: typeof fetch) {
  const response = await get(
    `https://api.npmjs.org/downloads/point/last-month/${name}`,
    { signal: AbortSignal.timeout(5000) }
  )
  // npm doesn't know a package in its first days.
  if (response.status === 404) return undefined
  if (!response.ok) throw new Error(`npm answered ${response.status}`)
  return answerSchema.parse(await response.json()).downloads
}

/**
 * The downloads of the packages that have any, by name. When npm doesn't
 * answer, a package goes without its count and the site still builds.
 */
export async function countDownloads(
  names: readonly string[],
  get: typeof fetch = fetch
): Promise<Record<string, number>> {
  const counts: Record<string, number> = {}
  await inBatches(names, async (name) => {
    try {
      const count = await downloadsOf(name, get)
      if (count) counts[name] = count
    } catch (error) {
      console.warn(`No download count for ${name}: ${String(error)}`)
    }
  })
  return counts
}
