import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import auth, { bearer, session } from "@def9/auth"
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
  /** An API key, as the Authorization header. */
  bearer?: string
  /** The organization, sent as the Def9-Tenant header. */
  org?: string
}

/** Starts an app with auth and organizations, with a first admin. */
export async function startApp(
  options: Parameters<typeof organizations>[0] = {},
  listeners: Listener[] = [],
  /** Reuses the data of an app that was stopped. */
  directory = mkdtempSync(join(tmpdir(), "def9-orgs-")),
  authOptions: Parameters<typeof auth>[0] = {}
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
      modules: [
        auth({ strategies: [session(), bearer()], ...authOptions }),
        organizations(options),
      ],
      listeners,
    })
  )
  await app.start()
  const adapters = app.modules.map((runner) => createRestAdapter(runner))

  async function call(
    path: string,
    { method = "GET", body, as, bearer, org }: RequestOptions = {}
  ) {
    const headers = new Headers()
    if (as) headers.set("cookie", as)
    if (bearer) headers.set("authorization", bearer)
    if (org) headers.set("def9-tenant", org)
    const url = `https://example.test/api/v1${path}`
    const adapter = /^\/(auth|users)\b/.test(path) ? adapters[0] : adapters[1]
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
  const adminCookie = signedIn.cookie!

  return {
    call,
    /**
     * Creates a role that grants these permissions, and returns its ID. It's
     * the app's own unless the caller names an organization.
     */
    async createRole(
      name: string,
      permissions: string[],
      caller: { as: string; org?: string } = { as: adminCookie }
    ) {
      const role = await call("/auth/roles", {
        method: "POST",
        body: { name },
        ...caller,
      })
      const id: string = role.body.data.id
      const { status, body } = await call(`/auth/roles/permissions/${id}`, {
        method: "PUT",
        body: { permissions },
        ...caller,
      })
      if (status !== 200) {
        const { code, message } = body.error
        throw new Error(`Granting permissions got ${code}: ${message}`)
      }
      return id
    },
    /** Calls the module as the app's own code. */
    asSystem: () => app.api(organizations).asSystem("test"),
    /** Runs what is due in the background. */
    runJobs: () => app.jobs.run(),
    /** The first admin's cookie. */
    adminCookie,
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
