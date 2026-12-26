// What Def9's own packages say about themselves, for the directory.
import { readFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import admin from "@def9/admin"
import auth from "@def9/auth"
import billing from "@def9/billing"
import type { Module } from "@def9/core"
import organizations from "@def9/organizations"
import planLimits from "@def9/plan-limits"
import { frontmatter } from "fumadocs-core/content/md/frontmatter"
import { z } from "zod"

import { packages } from "../../../../scripts/packages.mjs"
import { knownFrom, type OwnAdapter, type OwnModule } from "./cards.ts"
import { ownSchema } from "./schemas.ts"

const modules = [auth, organizations, billing, admin, planLimits] as Module[]

/** What a module's own page says about it, wherever the page's file is. */
async function modulePage(id: string) {
  const folder = join(import.meta.dirname, "../../content/docs/(modules)")
  const text = await readFile(join(folder, `${id}.mdx`), "utf8").catch(() =>
    readFile(join(folder, id, "index.mdx"), "utf8")
  )
  return z
    .object({ title: z.string(), description: z.string() })
    .parse(frontmatter(text).data)
}

/** What a package.json says, once it has what the directory needs. */
function manifestOf(manifest: { name: string; description: string }) {
  const { data, error } = ownSchema.safeParse({
    ...manifest,
    // npm shows it without a period.
    description: `${manifest.description}.`,
  })
  if (error)
    throw new Error(
      `Fix the package.json of ${manifest.name}:\n${z.prettifyError(error)}`
    )
  return data
}

/** The operations a module adds to, and the modules it only calls. */
export const relationsOf = (module: Module) => ({
  extends: Object.values(module.adds ?? {}).map(
    ({ module: { id }, operation }) => `${id}.${operation}`
  ),
  needs: (module.needs ?? []).map(({ id }) => id),
})

/** A module's code, which its package.json has to agree with. */
function moduleOf({ name, def9 }: ReturnType<typeof manifestOf>) {
  const module = modules.find(({ id }) => name === `@def9/${id}`)
  if (!module) throw new Error(`Add ${name} to the directory`)
  const said = [def9.id, def9.extends, def9.needs]
  const { extends: targets, needs } = relationsOf(module)
  const meant = [module.id, targets, needs]
  if (JSON.stringify(said) !== JSON.stringify(meant))
    throw new Error(
      `Fix def9 in the package.json of ${name}. Its code says ${JSON.stringify({ id: module.id, extends: targets, needs })}`
    )
  return module
}

/** Every module and adapter that Def9 publishes. */
export async function readOwn() {
  const own: {
    modules: (OwnModule & { name: string })[]
    adapters: OwnAdapter[]
  } = { modules: [], adapters: [] }
  for (const { cwd, manifest } of packages) {
    const folder = dirname(cwd)
    if (!/[/\\](modules|frameworks|databases|stores)$/.test(folder)) continue
    const said = manifestOf(manifest)
    if (said.def9.type === "adapter") own.adapters.push(said as OwnAdapter)
    else {
      const module = moduleOf(said)
      own.modules.push({
        name: said.name,
        module,
        page: await modulePage(module.id),
        category: said.def9.category,
      })
    }
  }
  return { ...own, known: knownFrom(own.modules, own.adapters) }
}
