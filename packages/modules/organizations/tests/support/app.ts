import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import auth from "@def9/auth"
import { defineConfig, defineLogger, type Listener } from "@def9/core"
import { createApp } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import { testDatabase } from "@def9/test-support"

import organizations from "@def9/organizations"

export const admin = {
  email: "admin@example.test",
  password: "admin password",
}

type RequestOptions = {
  method?: string
  body?: unknown
  /** The signed-in person's cookie. */
  as?: string
  /** The organization, sent as the Def9-Tenant header. */
  org?: string
}

/** Starts an app with auth and organizations, with a first admin. */
export async function startApp(
  options: Parameters<typeof organizations>[0] = {},
  listeners: Listener[] = [],
  /** Reuses the data of an app that was stopped. */
  directory = mkdtempSync(join(tmpdir(), "def9-orgs-"))
) {
  let setupToken: string | undefined
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write({ message }) {
          setupToken ??= /Setup token: (\S+)$/.exec(message)?.[1]
        },
      }),
      database: testDatabase({ directory }),
      modules: [auth(), organizations(options)],
      listeners,
    })
  )
  await app.start()
  const adapters = app.modules.map((runner) => createRestAdapter(runner))

  async function call(
    path: string,
    { method = "GET", body, as, org }: RequestOptions = {}
  ) {
    const headers = new Headers()
    if (as) headers.set("cookie", as)
    if (org) headers.set("def9-tenant", org)
    const url = `https://example.test/api/v1${path}`
    const adapter = path.startsWith("/auth") ? adapters[0] : adapters[1]
    const response = await adapter.handle({ url, method, headers, body })
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      body: JSON.parse(await response.text()),
    }
  }

  // An app restarted on the same data already has its first admin.
  if (setupToken) {
    await call("/auth/setup", {
      method: "POST",
      body: { ...admin, token: setupToken },
    })
  }
  const signedIn = await call("/auth/sign-in", { method: "POST", body: admin })

  return {
    call,
    /** Runs what is due in the background. */
    runJobs: () => app.jobs.run(),
    /** The first admin's cookie. */
    adminCookie: signedIn.cookie!,
    /** Signs up someone new and returns their cookie. */
    async signUp(email: string, name: string) {
      const { cookie, status } = await call("/auth/sign-up", {
        method: "POST",
        body: { email, name, password: "long enough password" },
      })
      if (status !== 200 || !cookie) throw new Error(`Sign-up got ${status}`)
      return cookie
    },
    /** Stops the app and keeps its data. */
    stop: () => app.close(),
    async close() {
      await app.close()
      rmSync(directory, { recursive: true, force: true })
    },
  }
}
