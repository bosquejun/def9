import { readFile } from "node:fs/promises"
import { join } from "node:path"
import { z } from "zod"

const facts = z.object({ operations: z.number(), permissions: z.number() })
const id = z.enum(["auth", "organizations", "feedback", "admin"])

/** What `scripts/generate.ts` counted in each module's contract. */
export async function readModuleFacts() {
  const file = join(process.cwd(), "content/generated/modules.json")
  const modules = z
    .array(facts.extend({ id }))
    .parse(JSON.parse(await readFile(file, "utf8")))
  return z
    .record(id, facts)
    .parse(Object.fromEntries(modules.map((module) => [module.id, module])))
}

export type ModuleFacts = Awaited<ReturnType<typeof readModuleFacts>>
