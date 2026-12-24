// Compile what the site's billing pages show in the packed app: the plans, the
// config for an app with organizations, and a billing page of the app's own.
// The Extensions page adds to that app, so its extension is checked here too.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageFiles } from "./docs-pages.mjs"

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

  const plans = pageFiles("billing/plans")
  assert.deepEqual([...plans.keys()], [config])
  // Only what the page is about may differ from the reader's own config.
  const withoutPlans = plans
    .get(config)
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
  write(config, plans.get(config))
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

  write(config, pageFiles("billing").get(config))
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
}
