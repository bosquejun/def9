import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"

const dates = z.record(z.string(), z.iso.datetime())

/**
 * When a docs page last changed, or nothing if Git can't say for sure.
 * `scripts/dates.ts` decides.
 */
export async function lastUpdated(page: { path: string }) {
  const file = join(process.cwd(), "content/generated/dates.json")
  return dates.parse(JSON.parse(await readFile(file, "utf8")))[page.path]
}
