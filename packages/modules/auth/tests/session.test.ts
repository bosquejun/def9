import assert from "node:assert/strict"
import { createHash } from "node:crypto"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { session as sessionStrategy } from "@def9/auth"
import { createSessionToken } from "@def9/auth/server"
import {
  createId,
  defineConfig,
  defineContract,
  defineModule,
  definePermissions,
  query,
} from "@def9/core"
import { createApp, defineHandlers } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

const sessionCookieName = "__Host-def9_session"

test("a custom session lookup reads opaque cookie sessions and hasPermission enforces grants", async () => {
  const user = {
    id: createId("usr"),
    email: "reader@example.test",
    name: "Reader",
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  }
  const { token, tokenHash } = createSessionToken()
  const expired = createSessionToken()
  assert.equal(Buffer.from(token, "base64url").byteLength, 32)
  assert.equal(tokenHash, createHash("sha256").update(token).digest("hex"))
  const activeSession = {
    user: { ...user, passwordHash: "private" },
    roles: ["reader"],
    expiresAt: new Date(Date.now() + 60_000).toISOString(),
  }
  const sessions = new Map([
    [tokenHash, activeSession],
    [
      expired.tokenHash,
      { ...activeSession, expiresAt: "2000-01-01T00:00:00.000Z" },
    ],
  ])
  const lookups: string[] = []
  let granted = false
  const authModule = auth({
    strategies: [
      sessionStrategy({
        findSession(hash) {
          lookups.push(hash)
          return sessions.get(hash) ?? null
        },
      }),
    ],
    hasPermission(userId, permission) {
      return granted && userId === user.id && permission === "report:read"
    },
  })
  const permissions = definePermissions({
    read: { description: "Read reports" },
  })
  const reports = defineModule({
    id: "report",
    contract: defineContract({
      permissions,
      operations: {
        read: query({
          path: "/",
          auth: permissions.read,
          input: z.object({}),
          output: z.object({ userId: z.string() }),
        }),
      },
    }),
  })
  const directory = mkdtempSync(join(tmpdir(), "def9-auth-"))
  const app = createApp(
    defineConfig({
      database: testDatabase({ directory }),
      modules: [authModule, reports],
    }),
    defineHandlers(reports, {
      read: ({ authUser }) => ({ userId: authUser.id }),
    })
  )
  try {
    await app.start()
    const [sessionAdapter, reportAdapter] = app.modules.map((runner) =>
      createRestAdapter(runner)
    )
    const session = (cookie?: string) =>
      sessionAdapter.handle(
        new Request("https://example.test/api/v1/auth/session", {
          headers: cookie ? { cookie } : {},
        })
      )
    const cookie = `${sessionCookieName}=${token}`
    for (const value of [
      undefined,
      `${sessionCookieName}=bad`,
      `${cookie}; ${cookie}`,
      `def9_session=${token}`,
    ]) {
      const response = await session(value)
      assert.equal(response.status, 401)
      assert.equal(response.headers.get("cache-control"), "no-store")
      assert.equal(
        JSON.parse(await response.text()).error.code,
        "UNAUTHENTICATED"
      )
    }
    assert.deepEqual(lookups, [])
    const stale = await session(`${sessionCookieName}=${expired.token}`)
    assert.equal(stale.status, 401)
    const active = await session(`theme=dark; ${cookie}`)
    assert.equal(active.status, 200)
    assert.equal(active.headers.get("cache-control"), "no-store")
    assert.deepEqual(await active.json(), {
      data: { user, roles: ["reader", "authenticated"] },
      error: null,
      meta: null,
    })
    assert.deepEqual(lookups, [expired.tokenHash, tokenHash])

    const report = () =>
      reportAdapter.handle(
        new Request("https://example.test/api/v1/reports", {
          headers: { cookie },
        })
      )
    assert.equal((await report()).status, 403)
    granted = true
    assert.equal((await report()).status, 200)
    sessions.delete(tokenHash)
    assert.equal((await report()).status, 401)
  } finally {
    await app.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test("auth() installs with defaults and supplies the app's provider", () => {
  const installed = auth()
  assert.deepEqual(
    installed.options.strategies.map(({ kind }) => kind),
    ["session"]
  )
  const [strategy] = installed.options.strategies
  assert.equal(strategy.kind, "session")
  assert.ok(strategy.kind === "session")
  assert.equal(strategy.ttlDays, 30)
  assert.doesNotThrow(() => defineConfig({ modules: [installed] }))
  assert.throws(
    () => auth({ strategies: [sessionStrategy(), sessionStrategy()] }),
    /List each strategy kind once/
  )
})
