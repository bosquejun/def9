import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestContext } from "node:test"

import auth from "@def9/auth"
import billing from "@def9/billing"
import { defineConfig, defineLogger } from "@def9/core"
import type { LogRecord } from "@def9/core/adapters"
import { createApp } from "@def9/core/server"
import { createRestAdapter } from "@def9/http"
import organizations from "@def9/organizations"
import planLimits from "@def9/plan-limits"
import { testDatabase } from "@def9/test-support"
import { z } from "zod"

/** The role that holds every permission inside an organization. */
export const ownerRole = "rol_system_admin-built-in"

type RequestOptions = {
  method?: string
  body?: unknown
  /** The signed-in person's cookie. */
  as?: string
  /** The organization, sent as the Def9-Tenant header. */
  org?: string
}

/** Starts an app where everyone is on one free plan with these limits. */
export async function startApp(
  t: TestContext,
  limits: Record<string, number | null>,
  options?: Parameters<typeof planLimits>[0]
) {
  const directory = mkdtempSync(join(tmpdir(), "def9-plan-limits-"))
  const logs: LogRecord[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write: (record) => void logs.push(record) }),
      database: testDatabase({ directory }),
      jobs: { worker: false },
      modules: [
        auth(),
        organizations(),
        billing({ plans: [{ id: "free", name: "Free", limits }] }),
        planLimits(options),
      ],
    })
  )
  await app.start()
  t.after(async () => {
    await app.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const adapters = app.modules.map((runner) => ({
    base: `/${runner.id}/`,
    adapter: createRestAdapter(runner, { onError: () => {} }),
  }))

  async function call(
    path: string,
    { method = "GET", body, as, org }: RequestOptions = {}
  ) {
    const headers = new Headers()
    if (as) headers.set("cookie", as)
    if (org) headers.set("def9-tenant", org)
    const found = adapters.find(({ base }) => `${path}/`.startsWith(base))
    if (!found) throw new Error(`No module answers ${path}`)
    const url = `https://example.test/api/v1${path}`
    const response = await found.adapter.handle({ url, method, headers, body })
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie")?.split(";")[0],
      body: JSON.parse(await response.text()),
    }
  }

  // Nobody can sign up before the app has its first admin.
  const token = logs
    .map(({ message }) => /Setup token: (\S+)$/.exec(message)?.[1])
    .find(Boolean)
  await call("/auth/setup", {
    method: "POST",
    body: { email: "admin@example.test", password: "admin password", token },
  })

  /** Signs up someone new and returns their cookie. */
  async function signUp(name: string) {
    const body = {
      email: `${name}@example.test`,
      name,
      password: "long enough password",
    }
    const { cookie, body: answer } = await call("/auth/sign-up", {
      method: "POST",
      body,
    })
    if (!cookie) throw new Error(`Sign-up failed: ${JSON.stringify(answer)}`)
    return cookie
  }

  /** Creates an organization, and returns what its owner does there. */
  async function createTeam(name: string) {
    const as = await signUp(name)
    const created = await call("/organizations", {
      method: "POST",
      body: { name },
      as,
    })
    const { id: org } = z.object({ id: z.string() }).parse(created.body.data)
    return {
      invite: () =>
        call("/organizations/current/invites", {
          method: "POST",
          body: { roleId: ownerRole },
          as,
          org,
        }),
      revoke: (id: string) =>
        call(`/organizations/current/invites/${id}`, {
          method: "DELETE",
          as,
          org,
        }),
      openInvites: async () =>
        z
          .array(z.object({ id: z.string() }))
          .parse(
            (await call("/organizations/current/invites", { as, org })).body
              .data
          ).length,
    }
  }

  const accept = (token: string, as: string) =>
    call("/organizations/invites/accept", {
      method: "POST",
      body: { token },
      as,
    })

  return { logs, signUp, createTeam, accept }
}
