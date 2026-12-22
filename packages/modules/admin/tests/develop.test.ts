import assert from "node:assert/strict"
import { mkdtemp, realpath } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"

import { develop } from "./support/develop.ts"
import { notes } from "./support/notes.ts"

// Def9 finds admin files with a hook that only Node has.
const options = { skip: "Bun" in globalThis, timeout: 60_000 }

async function openAdmin(t: TestContext, path: `/${string}`) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "def9 admin ")))
  const config = defineConfig({ modules: [auth(), notes(), admin({ path })] })
  const { origin, pathname } = await develop(t, config, root)
  assert.equal(pathname, `${path}/`)
  return (address: string, init?: RequestInit) =>
    fetch(origin + address, { headers: { accept: "text/html" }, ...init })
}

for (const path of ["/admin", "/ops/manage"] as const) {
  test(
    `the dev server opens the admin at ${path}, with or without a slash`,
    options,
    async (t) => {
      const get = await openAdmin(t, path)

      for (const [from, to] of [
        ["", "/"],
        ["?tab=a&next=/b?c", "/?tab=a&next=/b?c"],
      ]) {
        const { status, headers } = await get(path + from, {
          redirect: "manual",
        })
        assert.equal(status, 302, path + from)
        assert.equal(headers.get("location"), path + to)
      }

      for (const rest of ["", "?tab=a", "/", "/?tab=a", "/flags?tab=a"]) {
        const response = await get(path + rest)
        assert.equal(response.status, 200, path + rest)
        assert.match(await response.text(), /<div id="root">/)
      }

      // A longer name that starts the same is another address.
      assert.equal((await get(`${path}istrator`)).status, 404)
    }
  )
}
