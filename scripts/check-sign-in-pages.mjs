// Compile what the site's Google and GitHub page shows in the packed app: the
// config, the keys, and the buttons and return page of an app's own frontend.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageFiles } from "./docs-pages.mjs"

const config = "src/def9.config.ts"

/**
 * Follows the page from a new app, in a folder of its own. `command` runs the
 * CLI there and `node` runs Node.
 */
export function followSignIn(root, manifest, { command, node }) {
  mkdirSync(root)
  const read = (file) => readFileSync(join(root, file), "utf8")
  const write = (file, source) => {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), source)
  }

  write("package.json", JSON.stringify(manifest))
  command("init")
  const page = pageFiles("auth/google-and-github")
  // Only what the page is about may differ from the reader's own config.
  assert.equal(
    page
      .get(config)
      .replace("auth, { github, google }", "auth")
      .replace("auth({ signInWith: [google(), github()] })", "auth()"),
    read(config),
    "The page shows another config"
  )
  for (const [file, source] of page) write(file, source)

  // The page leaves the client, JSX and the browser's types to other pages.
  const client = "src/web/query.ts"
  write(client, pageFiles("client/tanstack-query").get(client))
  write(
    "src/web/api.ts",
    `import { contract as auth } from "@def9/auth/contract"
import { createClient } from "@def9/client"

export const api = createClient({ modules: { auth } })
`
  )
  const tsconfig = JSON.parse(read("tsconfig.json"))
  tsconfig.compilerOptions.jsx = "react-jsx"
  tsconfig.compilerOptions.lib.push("DOM", "DOM.Iterable")
  write("tsconfig.json", JSON.stringify(tsconfig))
  command("check")

  // The page's .env has the names that both services' keys are read from.
  const ready = node(
    "--env-file=.env",
    "--input-type=module",
    "--eval",
    `import { github, google } from "@def9/auth"
    console.log([google(), github()].every(({ page }) => page?.ready))`
  )
  assert.equal(ready.trim(), "true", "The page's .env misses a key")
}
