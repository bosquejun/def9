// Exercise the compiled sample over HTTP, with no workspace imports.
import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { randomUUID } from "node:crypto"
import { once } from "node:events"
import { mkdirSync, mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { setTimeout as delay } from "node:timers/promises"
import { fileURLToPath } from "node:url"

const root = mkdtempSync(join(tmpdir(), "def9-recovery-"))
const live = join(root, "live.sqlite")
const snapshot = join(root, "backup.sqlite")
const restored = join(root, "restored", "app.sqlite")
const setup = randomUUID()
const owner = { email: "owner@example.test", password: randomUUID() }
const guest = { email: "guest@example.test", password: randomUUID() }

function copy(source, destination) {
  execFileSync(
    process.execPath,
    [
      fileURLToPath(new URL("./snapshot-sqlite.mjs", import.meta.url)),
      source,
      destination,
    ],
    { timeout: 15000, stdio: "pipe" }
  )
}

async function serve(filename, exercise) {
  const server = spawn(process.execPath, ["dist/server.js"], {
    cwd: new URL("../apps/sample/", import.meta.url),
    env: {
      PATH: process.env.PATH,
      DEF9_SQLITE_PATH: filename,
      DEF9_PORT: "0",
      DEF9_HOST: "127.0.0.1",
      DEF9_AUTH_SETUP_TOKEN: setup,
      DEF9_SECURE_COOKIES: "false",
      DEF9_TELEMETRY_DISABLED: "true",
    },
  })
  let log = ""
  const closed = once(server, "close")
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => {
      log += chunk
    })
  try {
    const deadline = Date.now() + 20000
    while (
      !log.includes("Def9 API listening at ") &&
      server.exitCode === null &&
      Date.now() < deadline
    )
      await delay(50)
    const base = log.match(
      /Def9 API listening at (http:\/\/127\.0\.0\.1:\d+)/
    )?.[1]
    assert.ok(base, log.replaceAll(setup, "<redacted>"))
    async function call(
      path,
      status,
      { cookie, tenant, body, method = body ? "POST" : "GET" } = {}
    ) {
      const headers = {}
      if (cookie) headers.cookie = cookie
      if (tenant) headers["def9-tenant"] = tenant
      if (body) headers["content-type"] = "application/json"
      const res = await fetch(base + "/api/v1/" + path, {
        method,
        headers,
        body: JSON.stringify(body),
        signal: AbortSignal.timeout(10000),
      })
      const result = await res.json()
      assert.equal(
        res.status,
        status,
        method + " " + path + " " + (result.error?.code ?? "")
      )
      if (path.startsWith("auth/") && result.data?.user) {
        const cookie = res.headers.getSetCookie()[0]?.split(";")[0]
        assert.ok(cookie)
        return { cookie, id: result.data.user.id }
      }
      return result.data
    }
    await exercise(call)
  } finally {
    if (server.exitCode === null) server.kill("SIGTERM")
    const timeout = setTimeout(() => server.kill("SIGKILL"), 10000)
    try {
      assert.equal((await closed)[0], 0, "Server did not exit cleanly")
    } finally {
      clearTimeout(timeout)
    }
  }
}

try {
  const boards = []
  let guestId
  await serve(live, async (call) => {
    const { cookie } = await call("auth/setup", 200, {
      body: { ...owner, token: setup },
    })
    const member = await call("auth/sign-up", 200, { body: guest })
    guestId = member.id
    for (const name of ["Orchid", "Iris"]) {
      const { id: tenant } = await call("organizations", 201, {
        cookie,
        body: { name },
      })
      const item = await call("feedbacks", 201, {
        cookie,
        tenant,
        body: { title: name + " request" },
      })
      boards.push({ tenant, item })
    }
    const { tenant } = boards[0]
    await call("feedbacks", 404, { cookie: member.cookie, tenant })
    const role = await call("auth/roles", 201, {
      cookie,
      tenant,
      body: { name: "participant" },
    })
    const { token } = await call("organizations/current/invites", 200, {
      cookie,
      tenant,
      body: { roleId: role.id },
    })
    await call("organizations/invites/accept", 200, {
      cookie: member.cookie,
      body: { token },
    })
    await call("organizations/current/invites", 403, {
      cookie: member.cookie,
      tenant,
    })
    copy(live, snapshot)
    assert.throws(() => copy(live, snapshot), /EEXIST/)
    await call("feedbacks", 201, {
      cookie,
      tenant,
      body: { title: "After backup" },
    })
  })
  mkdirSync(join(root, "restored"))
  copy(snapshot, restored)
  await serve(restored, async (call) => {
    const { cookie } = await call("auth/sign-in", 200, { body: owner })
    const member = await call("auth/sign-in", 200, { body: guest })
    assert.equal(member.id, guestId)
    for (const { tenant, item } of boards) {
      assert.deepEqual(await call("feedbacks", 200, { cookie, tenant }), [item])
    }
    const { tenant, item } = boards[0]
    const access = { cookie: member.cookie, tenant }
    assert.deepEqual(await call("feedbacks/" + item.id, 200, access), item)
    await call("feedbacks", 404, {
      cookie: member.cookie,
      tenant: boards[1].tenant,
    })
    await call("organizations/current/invites", 403, access)
    await call("organizations/current/members/" + guestId, 200, {
      cookie,
      tenant,
      method: "DELETE",
    })
    await call("feedbacks/" + item.id, 404, access)
    await call("feedbacks", 404, { ...access, body: { title: "Revoked" } })
  })
  await serve(restored, async (call) => {
    const { cookie } = await call("auth/sign-in", 200, { body: guest })
    assert.deepEqual(await call("organizations", 200, { cookie }), [])
    await call("feedbacks", 404, { cookie, tenant: boards[0].tenant })
  })
  console.log(
    "Restored both boards and membership. Revocation survived restart."
  )
} finally {
  rmSync(root, { recursive: true, force: true })
}
