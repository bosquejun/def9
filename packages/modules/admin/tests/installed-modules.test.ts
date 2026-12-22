import assert from "node:assert/strict"
import { readdir, readFile, rm } from "node:fs/promises"
import { join } from "node:path"
import { test } from "node:test"

import { buildAdmin } from "@def9/core/server"

import { develop } from "./support/develop.ts"
import { installedApp } from "./support/installed.ts"

// Def9 finds admin files with a hook that only Node has.
const options = { skip: "Bun" in globalThis, timeout: 60_000 }

test(
  "in development, screens get the contract object of the installed module",
  options,
  async (t) => {
    const { root, config } = await installedApp()
    const url = await develop(t, config, root)

    /** The addresses a served file imports. The browser runs each one once. */
    async function importsOf(address: string) {
      const response = await fetch(new URL(address, url))
      const text = await response.text()
      assert.equal(response.status, 200, text)
      return [...text.matchAll(/from "([^"]+)"/g)].map(([, from]) => from!)
    }
    const entries = await importsOf("main.js")
    async function peopleContractIn(folder: string) {
      const entry = entries.find((address) => address.includes(folder))
      assert.ok(entry, `${folder} is in ${entries.join(", ")}`)
      return (await importsOf(entry)).filter((address) =>
        /people.*contract/.test(address)
      )
    }

    const registered = await peopleContractIn("/people/dist/admin/")
    assert.equal(registered.length, 1)
    // A second address would be a second object, which useModule() can't find.
    assert.deepEqual(await peopleContractIn("/teams/dist/admin/"), registered)
    assert.deepEqual(await peopleContractIn("/notes/admin/"), registered)
  }
)

test("the build uses the admin's own copy of the core", options, async (t) => {
  const { root, config } = await installedApp()
  t.after(() => rm(root, { recursive: true, force: true }))
  await buildAdmin(config, root)
  const assets = join(root, "dist", "admin-app", "assets")
  const scripts = (await readdir(assets)).filter((name) => name.endsWith(".js"))
  const script = await Promise.all(
    scripts.map((name) => readFile(join(assets, name), "utf8"))
  )
  assert.doesNotMatch(script.join("\n"), /the app's other core/)
})
