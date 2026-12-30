// Compile what the site's billing pages show in the packed app: the plans, the
// configs for an app with and without organizations, and a billing page of the app's own.
// The Extensions page adds to that app, so its extension is checked here too.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { codeBlocks, pageFiles } from "./docs-pages.mjs"

const config = "src/def9.config.ts"

/** The CLI puts a new import first, and the pages sort them. */
const sortImports = (source) =>
  source.replace(/^(?:import .*\n)+/, (lines) =>
    lines.split("\n").filter(Boolean).sort().join("\n")
  )

/**
 * Follows the pages from a new app, in a folder of its own. `command` runs the
 * CLI there.
 */
export function followBilling(root, manifest, command) {
  mkdirSync(root)
  const read = (file) => readFileSync(join(root, file), "utf8")
  const write = (file, source) => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), source)
  }
  const modules = () =>
    JSON.parse(command("describe")).modules.map(({ id }) => id)

  write("package.json", JSON.stringify(manifest))
  command("init")
  command("add", "billing")
  const added = read(config)

  // The page writes the config twice: with the plans in it, then importing them.
  const plansFile = "src/config/billing.ts"
  const blocks = codeBlocks("billing/plans").filter(({ file }) => file)
  assert.deepEqual(
    blocks.map(({ file }) => file),
    [config, plansFile, config]
  )
  const [inline, plans, split] = blocks.map(({ code }) => code)
  // Only what the page is about may differ from the reader's own config.
  const withoutPlans = inline
    .replace(/billing\(\{[^]*?\n {4}\}\)/, "billing()")
    .replace(
      /modules: \[\s+auth\(\),\s+billing\(\),\s+\]/,
      () => "modules: [auth(), billing()]"
    )
  assert.equal(
    sortImports(withoutPlans),
    sortImports(added),
    "The plans page shows another config"
  )
  write(config, inline)
  assert.deepEqual(modules(), ["auth", "billing"])
  write(plansFile, plans)
  write(config, split)
  command("check")
  assert.deepEqual(modules(), ["auth", "billing"])

  // The page of the app's own needs JSX and the browser, as its guide says.
  const page = pageFiles("billing/billing-page")
  assert.ok(page.size)
  for (const [file, source] of page) write(file, source)
  const tsconfig = JSON.parse(read("tsconfig.json"))
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.lib.push("DOM", "DOM.Iterable")
  write("tsconfig.json", JSON.stringify(tsconfig))
  command("check")

  // The page shows a whole config for an app with organizations, then without.
  const configs = codeBlocks("billing").filter(({ file }) => file === config)
  assert.equal(configs.length, 2)
  const [withOrganizations, withoutOrganizations] = configs
  write(config, withoutOrganizations.code)
  command("check")
  assert.deepEqual(modules(), ["auth", "billing"])
  write(config, withOrganizations.code)
  command("check")
  assert.deepEqual(modules(), ["auth", "organizations", "billing"])

  const extension = pageFiles("extensions")
  assert.deepEqual([...extension.keys()].sort(), [
    config,
    "src/modules/plan-limits/index.ts",
    "src/modules/plan-limits/server/handlers.ts",
  ])
  for (const [file, source] of extension) write(file, source)
  command("check")
  const { needs, adds } = JSON.parse(command("describe")).modules.find(
    ({ id }) => id === "plan-limits"
  )
  assert.deepEqual(needs, ["billing"])
  assert.deepEqual(adds, [
    {
      name: "memberLimit",
      kind: "before",
      target: "organizations.createInvite",
      enabled: true,
    },
  ])

  // The page for the packaged extension shows a whole config too.
  write(config, pageFiles("plan-limits").get(config))
  command("check")
  assert.deepEqual(modules(), [
    "auth",
    "organizations",
    "billing",
    "plan-limits",
  ])
}
