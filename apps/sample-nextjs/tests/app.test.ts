import assert from "node:assert/strict"
import { execFileSync, spawn } from "node:child_process"
import { once } from "node:events"
import { mkdtempSync, rmSync } from "node:fs"
import { createServer, type AddressInfo } from "node:net"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { after, before, test } from "node:test"
import { fileURLToPath } from "node:url"

const root = fileURLToPath(new URL("../", import.meta.url))
const folder = mkdtempSync(join(tmpdir(), "def9-sample-nextjs-"))
const token = "a-setup-token-that-only-this-test-knows"
/** Next.js runs on Node here, also while Bun runs the tests. */
const node = process.versions.bun ? "node" : process.execPath

const env = {
  ...process.env,
  NODE_ENV: undefined,
  NEXT_TELEMETRY_DISABLED: "1",
  DEF9_TELEMETRY_DISABLED: "true",
  DEF9_AUTH_SETUP_TOKEN: token,
  DEF9_SQLITE_PATH: join(folder, "app.sqlite"),
} as unknown as NodeJS.ProcessEnv

let url = ""
let stop = async () => {}

before(async () => {
  execFileSync(node, ["src/migrate.ts"], { cwd: root, env })
  const probe = createServer().listen(0, "127.0.0.1")
  await once(probe, "listening")
  const { port } = probe.address() as AddressInfo
  probe.close()
  await once(probe, "close")
  const child = spawn(
    node,
    ["node_modules/next/dist/bin/next", "start", "--port", String(port)],
    { cwd: root, env, stdio: "pipe" }
  )
  stop = async () => {
    if (child.exitCode !== null) return
    const exited = once(child, "exit")
    child.kill("SIGTERM")
    await exited
  }
  let output = ""
  await new Promise<void>((resolve, reject) => {
    for (const stream of [child.stdout, child.stderr]) {
      stream.on("data", (chunk) => {
        output += String(chunk)
        if (output.includes("Ready in")) resolve()
      })
    }
    child.once("exit", () => reject(new Error(output)))
  })
  url = `http://localhost:${port}`
})

after(async () => {
  await stop()
  rmSync(folder, { recursive: true, force: true })
})

async function call(path: string, body?: object, cookie?: string) {
  const response = await fetch(`${url}/api/v1/${path}`, {
    method: body ? "POST" : "GET",
    headers: {
      ...(body && { "content-type": "application/json" }),
      ...(cookie && { cookie }),
    },
    body: body && JSON.stringify(body),
  })
  const answer = (await response.json()) as { data: unknown }
  return {
    status: response.status,
    data: answer.data,
    cookie: response.headers.get("set-cookie")?.split(";")[0],
  }
}

async function page(path: string, cookie?: string) {
  const response = await fetch(url + path, {
    headers: cookie ? { cookie } : {},
  })
  return response.text()
}

test("pages and the API share one app, and each checks access", async () => {
  // The API first. It starts Def9 in the Route Handler's bundle, and the pages
  // still have to recognize its errors, such as nobody being signed in.
  assert.equal((await call("feedbacks")).status, 401)
  const home = await page("/")
  assert.match(home, /<h1[^>]*>Changelog<\/h1>/)
  assert.match(home, /Sign in/)
  assert.match(await page("/admin/feedback"), /<title>Next\.js Sample<\/title>/)

  const password = "a password for the test"
  const admin = await call("auth/setup", {
    token,
    email: "admin@example.test",
    password,
  })
  assert.equal(admin.status, 200)
  const member = await call("auth/sign-up", {
    email: "member@example.test",
    password,
  })
  assert.ok(admin.cookie && member.cookie)

  const release = { title: "First", notes: "It works" }
  assert.equal((await call("releases", release, member.cookie)).status, 403)
  assert.equal((await call("releases", release, admin.cookie)).status, 201)

  const request = { title: "Dark mode" }
  assert.equal((await call("feedbacks", request, member.cookie)).status, 201)
  const requests = await page("/requests", member.cookie)
  assert.match(requests, /member@example\.test/)
  assert.match(requests, /Dark mode/)
  assert.doesNotMatch(await page("/requests"), /Dark mode/)
})
