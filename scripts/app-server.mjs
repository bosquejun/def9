// Starts a built app on a free port of this computer, for checks to use.
import { spawn } from "node:child_process"
import { once } from "node:events"
import { setTimeout as delay } from "node:timers/promises"

/** Runs `dist/server.js` in a folder and resolves once it listens. */
export async function startServer({ cwd, token, env }) {
  const server = spawn(process.execPath, ["dist/server.js"], {
    cwd,
    env: {
      PATH: process.env.PATH,
      DEF9_PORT: "0",
      DEF9_HOST: "127.0.0.1",
      DEF9_AUTH_SETUP_TOKEN: token,
      DEF9_SECURE_COOKIES: "false",
      // A check isn't usage.
      DEF9_TELEMETRY_DISABLED: "true",
      ...env,
    },
  })
  let log = ""
  for (const stream of [server.stdout, server.stderr])
    stream.on("data", (chunk) => {
      log += chunk
    })
  for (let tries = 0; tries < 400 && server.exitCode === null; tries++) {
    const [, base] = /listening at (http:\/\/127\.0\.0\.1:\d+)/.exec(log) ?? []
    if (base)
      return {
        base,
        async close() {
          const closed = once(server, "close")
          server.kill()
          await closed
        },
      }
    await delay(50)
  }
  server.kill()
  throw new Error(log.replaceAll(token, "<redacted>"))
}

/** Calls the app's API as one visitor, keeping the session it gets. */
export function apiClient(base) {
  let cookie = ""
  return async (
    path,
    body,
    method = body ? "POST" : "GET",
    { tenant } = {}
  ) => {
    const response = await fetch(`${base}/api/v1/${path}`, {
      method,
      headers: {
        cookie,
        ...(body && { "content-type": "application/json" }),
        ...(tenant && { "def9-tenant": tenant }),
      },
      body: JSON.stringify(body),
    })
    const { data, error } = await response.json()
    if (error) throw new Error(`${path}: ${error.message}`)
    cookie ||= response.headers.getSetCookie()[0]?.split(";")[0] ?? ""
    return data
  }
}

/** Signs in through the admin's own form, by keyboard. */
export async function signIn(page, { email, password }) {
  await page.go("/admin")
  await page.lands('input "Email"')
  await page.type(email)
  await page.press("Tab")
  await page.type(password)
  await page.press("Enter")
}
