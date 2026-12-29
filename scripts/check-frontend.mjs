// Follow the site's frontend guide in the packed app, then ask for its page.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageFiles } from "./docs-pages.mjs"

/** Runs in the app: starts it on a free port and prints what it answers. */
const visit = `
const { createApp } = await import("@def9/core/server")
const { fastify } = await import("@def9/fastify")
const { default: config } = await import("./dist/def9.config.js")
const app = createApp({ ...config, logger: { write() {} }, framework: fastify({ port: 0 }) })
const url = await app.start()
const answers = []
for (const path of ["/", "/products/1", "/api/unknown", "/api/v1/storefronts/get-welcome"]) {
  const response = await fetch(url + path)
  answers.push([response.status, await response.text()])
}
await app.close()
console.log("answers=" + JSON.stringify(answers))
`

/**
 * Follows the guide in a folder of its own. `command` runs the CLI there and
 * `node` runs Node.
 */
export function followFrontend(root, manifest, { command, node }) {
  mkdirSync(root)
  writeFileSync(join(root, "package.json"), JSON.stringify(manifest))
  command("init")
  const { exclude } = JSON.parse(readFileSync(join(root, "tsconfig.json")))
  assert.deepEqual(exclude, ["src/modules/*/web"])

  for (const [file, source] of pageFiles("frontend")) {
    mkdirSync(dirname(join(root, file)), { recursive: true })
    writeFileSync(join(root, file), source)
  }
  command("build")
  // Vite doesn't check types, so the guide's own tsconfig has to.
  node(
    join(root, "../node_modules/typescript/bin/tsc"),
    "-p",
    "src/modules/storefront/web"
  )

  const output = node("--input-type=module", "--eval", visit)
  const [home, page, wrong, welcome] = JSON.parse(
    /^answers=(.*)$/m.exec(output)[1]
  )
  assert.equal(home[0], 200)
  assert.match(home[1], /<title>Store<\/title>/)
  assert.deepEqual(page, home)
  assert.equal(wrong[0], 404)
  assert.match(welcome[1], /Welcome to the store/)
}
