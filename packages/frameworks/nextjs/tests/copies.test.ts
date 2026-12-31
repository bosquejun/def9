import assert from "node:assert/strict"
import { join } from "node:path"
import { after, test } from "node:test"
import { pathToFileURL } from "node:url"

import { createNextApp } from "./support/next-app.ts"

const apps = [createNextApp(), createNextApp()]
after(() => Promise.all(apps.map((app) => app.remove())))

/** Loads the packages of one app, which no other app shares. */
async function load(root: string) {
  const at = <Loaded>(file: string) =>
    import(
      pathToFileURL(join(root, "node_modules/@def9", file)).href
    ) as Promise<Loaded>
  const { defineConfig } =
    await at<typeof import("@def9/core")>("core/dist/index.js")
  const { nextjs } = await at<typeof import("@def9/nextjs/config")>(
    "nextjs/dist/options.js"
  )
  const running = await at<typeof import("../src/running.ts")>(
    "nextjs/dist/running.js"
  )
  running.offerConfig(defineConfig({ framework: nextjs(), modules: [] }))
  return running
}

// In a monorepo Next.js bundles Def9 once for pages and once for Route
// Handlers, and one process may load both before either starts the app.
test("a page starts the app when a Route Handler's copy was loaded first", async () => {
  await load(apps[0].root)
  const page = await load(apps[1].root)
  await page.withRunning(async ({ app }) => {
    assert.equal(typeof app.close, "function")
    await app.close()
  })
})
