import assert from "node:assert/strict"
import { once } from "node:events"
import { mkdtemp, realpath, rm } from "node:fs/promises"
import { createServer, type AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import admin from "@def9/admin"
import auth from "@def9/auth"
import { defineConfig } from "@def9/core"
import { developAdmin } from "@def9/core/server"

import { notes } from "./support/notes.ts"

// Def9 finds admin files with a hook that only Node has.
const options = { skip: "Bun" in globalThis, timeout: 60_000 }

async function freePort() {
  const probe = createServer().listen(0, "localhost")
  await once(probe, "listening")
  const { port } = probe.address() as AddressInfo
  probe.close()
  await once(probe, "close")
  return port
}

async function develop(t: TestContext, path: `/${string}`) {
  const root = await realpath(await mkdtemp(join(tmpdir(), "def9 admin ")))
  t.after(() => rm(root, { recursive: true, force: true }))
  const port = await freePort()
  const { url, close } = await developAdmin(
    defineConfig({ modules: [auth(), notes(), admin({ path })] }),
    { port, apiUrl: "http://127.0.0.1:1" },
    root
  )
  t.after(close)
  const origin = `http://localhost:${port}`
  assert.equal(url, `${origin}${path}/`)
  return (address: string, init?: RequestInit) =>
    fetch(origin + address, { headers: { accept: "text/html" }, ...init })
}

for (const path of ["/admin", "/ops/manage"] as const) {
  test(
    `the dev server opens the admin at ${path}, with or without a slash`,
    options,
    async (t) => {
      const get = await develop(t, path)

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
