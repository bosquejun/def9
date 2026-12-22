// Write and exercise the site's tutorial in the packed app.
import assert from "node:assert/strict"
import { mkdirSync, readFileSync, writeFileSync } from "node:fs"
import { dirname, join } from "node:path"

import { pageFiles } from "./docs-pages.mjs"

const config = "src/def9.config.ts"

/** Follows the tutorial in a new app, whose config must match the site's. */
export function writeWaitlist(root) {
  assert.equal(
    readFileSync(join(root, config), "utf8"),
    pageFiles("project-structure").get(config),
    "The site shows a different config from the one def9 init writes"
  )
  const files = pageFiles("waitlist")
  assert.deepEqual([...files.keys()].sort(), [
    config,
    "src/join.ts",
    "src/modules/waitlist/contract.ts",
    "src/modules/waitlist/index.ts",
    "src/modules/waitlist/server/handlers.ts",
    "src/modules/waitlist/server/migrations.ts",
    "src/modules/waitlist/server/services.ts",
  ])
  for (const [file, source] of files) {
    const path = join(root, file)
    mkdirSync(dirname(path), { recursive: true })
    writeFileSync(path, source)
  }
}

// This function runs as a Node module inside the isolated app. Resolve all
// Def9 imports there, including the client that consumes the example.
export async function exerciseWaitlist() {
  const { default: assert } = await import("node:assert/strict")
  const { createClient } = await import("@def9/client")
  const { createRestAdapter } = await import("@def9/http")
  const { defineConfig, defineLogger } = await import("@def9/core")
  const { createApp } = await import("@def9/core/server")
  const { default: config } = await import("./dist/def9.config.js")
  const { contract: waitlist } =
    await import("./dist/modules/waitlist/contract.js")
  let token
  const app = createApp(
    defineConfig({
      database: config.database,
      modules: config.modules.filter(
        (entry) => (entry.module ?? entry).id !== "admin"
      ),
      logger: defineLogger({
        write({ message }) {
          token ??= /Setup token: (\S+)$/.exec(message)?.[1]
        },
      }),
    })
  )
  await app.start()
  try {
    const adapter = (id) =>
      createRestAdapter(
        app.modules.find((mod) => mod.id === id),
        { onError: (err) => console.error(err) }
      )
    const board = adapter("waitlist")
    let cookie
    const api = createClient({
      modules: { waitlist },
      baseUrl: "https://example.test",
      fetch: async (url, { headers, method, body }) => {
        if (cookie) headers.set("cookie", cookie)
        return board.handle({
          url,
          method,
          headers,
          body: body ? JSON.parse(body) : undefined,
          ip: "127.0.0.1",
        })
      },
    })
    const email = "reader@example.test"
    await assert.rejects(api.waitlist.list({}), { status: 401 })
    await assert.rejects(api.waitlist.join({ email: "bad" }), { status: 400 })
    for (const value of [email, email.toUpperCase()]) {
      const response = await api.waitlist.join({ email: value })
      assert.deepEqual(response.data, { success: true })
    }
    const setup = await adapter("auth").handle({
      url: "https://example.test/api/v1/auth/setup",
      method: "POST",
      headers: new Headers(),
      body: {
        email: "admin@example.test",
        password: "a temporary test password",
        token,
      },
    })
    assert.equal(setup.status, 200)
    cookie = setup.headers.get("set-cookie")?.split(";")[0]
    const { data } = await api.waitlist.list({})
    assert.deepEqual(
      data.map((row) => row.email),
      [email]
    )
  } finally {
    await app.close()
  }
}
