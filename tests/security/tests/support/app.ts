import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestContext } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"
import { defineConfig, defineLogger, type AppConfig } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { responseEnvelopeSchema } from "@def9/http"
import organizations from "@def9/organizations"
import { breakDatabase, storedText, testDatabase } from "@def9/test-support"
import { z } from "zod"

import { noteHandlers, notes } from "./notes.ts"
import { startPayments } from "./payments.ts"
import { startProviders } from "./providers.ts"
import { readReference } from "./reference.ts"

export const password = "a long enough password"
const setupToken = "setup-token-for-the-security-tests-only"

const sessionSchema = z.object({ user: z.object({ id: z.string() }) })
const keySchema = z.object({ id: z.string(), key: z.string() })
const recordSchema = z.object({ id: z.string() })
const pageSchema = z.object({ url: z.string() })

type CallOptions = {
  headers?: Record<string, string>
  /** Sent as JSON. */
  body?: unknown
  /** Sent as it is, as `application/json` unless the headers say otherwise. */
  raw?: string
}

/**
 * Starts a real app on its own port and database, and creates its admin.
 * Turn limits off to send more requests than the rate limits allow, or setup
 * off to create the admin in the test. Turn tenants on to make the app
 * multi-tenant. The extensions are installed next to its modules.
 */
export async function startServer(
  t: TestContext,
  {
    limits = true,
    setup = true,
    tenants = false,
    extensions = [],
  }: {
    limits?: boolean
    setup?: boolean
    tenants?: boolean
    extensions?: AppConfig["modules"]
  } = {}
) {
  const directory = mkdtempSync(join(tmpdir(), "def9-security-"))
  const logs: string[] = []
  const payments = await startPayments(t)
  const providers = await startProviders(t)
  const app = createApp(
    defineConfig({
      // Stripe's events are handled when a test says so.
      jobs: { worker: false },
      framework: fastify({ port: 0, scalar: true }),
      database: testDatabase({ directory }),
      logger: defineLogger({
        write({ level, message, fields }) {
          logs.push(
            JSON.stringify({ level, message, fields }, (_key, value) =>
              value instanceof Error ? value.stack : value
            )
          )
        },
      }),
      security: limits ? undefined : { rateLimit: false },
      modules: [
        auth({
          strategies: [session(), bearer(), basic()],
          signInWith: providers.signInWith,
          setupToken,
        }),
        notes(),
        ...(tenants ? [organizations()] : []),
        payments.module,
        ...extensions,
      ],
    }),
    noteHandlers
  )
  t.after(async () => {
    await app.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const address = await app.start()
  const document = await fetch(`${address}/api/docs/openapi.json`)
  const reference = readReference(await document.json())

  async function call(
    method: string,
    path: string,
    { headers = {}, body, raw }: CallOptions = {}
  ) {
    const content =
      raw ?? (body === undefined ? undefined : JSON.stringify(body))
    const response = await fetch(`${address}${path}`, {
      method,
      headers: {
        ...(content === undefined
          ? {}
          : { "content-type": "application/json" }),
        ...headers,
      },
      body: content,
    })
    const text = await response.text()
    const json: unknown = JSON.parse(text)
    const { data, error } = responseEnvelopeSchema.parse(json)
    // Every call in every suite also checks the API reference.
    const problem = reference.problemWith(method, path, response.status, json)
    if (problem) throw new Error(problem)
    const cookie = response.headers.get("set-cookie")
    return {
      status: response.status,
      headers: response.headers,
      text,
      data,
      code: error?.code,
      message: error?.message,
      setCookie: cookie,
      /** The session this response started, as request headers. */
      session: { cookie: cookie?.split(";")[0] ?? "" },
    }
  }

  /** Calls that the test needs to succeed before it can check anything. */
  async function must(method: string, path: string, options?: CallOptions) {
    const response = await call(method, path, options)
    if (response.status >= 300) {
      throw new Error(`${method} ${path} failed: ${response.text}`)
    }
    return response
  }

  /** A person, with the headers that send each of their credentials. */
  function person(email: string, started: Awaited<ReturnType<typeof must>>) {
    const { id } = sessionSchema.parse(started.data).user
    const encoded = Buffer.from(`${email}:${password}`).toString("base64")
    return {
      id,
      email,
      session: started.session,
      basic: { authorization: `Basic ${encoded}` },
    }
  }

  const adminEmail = "admin@example.test"
  const admin = setup
    ? person(
        adminEmail,
        await must("POST", "/api/v1/auth/setup", {
          body: { token: setupToken, email: adminEmail, password },
        })
      )
    : {
        id: "",
        email: "",
        session: { cookie: "" },
        basic: { authorization: "" },
      }

  /** Creates one of the app's own roles, or of the organization the headers name. */
  async function createRole(
    name: string,
    permissions: readonly string[],
    headers: Record<string, string> = admin.session
  ) {
    const { data } = await must("POST", "/api/v1/auth/roles", {
      headers,
      body: { name },
    })
    const { id } = recordSchema.parse(data)
    await must("PUT", `/api/v1/auth/roles/permissions/${id}`, {
      headers,
      body: { permissions },
    })
    return id
  }

  async function createKey(name: string, roleIds: readonly string[] = []) {
    const { data } = await must("POST", "/api/v1/auth/api-keys", {
      headers: admin.session,
      body: { name, roleIds },
    })
    const { id, key } = keySchema.parse(data)
    return { id, key, bearer: { authorization: `Bearer ${key}` } }
  }

  async function signUp(name: string) {
    const email = `${name}@example.test`
    return person(
      email,
      await must("POST", "/api/v1/auth/sign-up", { body: { email, password } })
    )
  }

  const { stripe } = payments
  let delivered = stripe.store.events.length
  /** Has Stripe send what it hasn't sent yet, and the app handle it. */
  async function deliver() {
    const events = stripe.store.events.slice(delivered)
    delivered = stripe.store.events.length
    for (const event of events) {
      const { body, signature } = stripe.deliver(event)
      await must("POST", "/api/v1/billing/webhooks/payments", {
        raw: body,
        headers: { "stripe-signature": signature },
      })
    }
    await app.jobs.run()
    return events
  }

  return {
    call,
    must,
    admin,
    stripe,
    /** The stand-in for Google and GitHub. */
    providers,
    deliver,

    /** Subscribes the caller to the paid plan, as if they paid on Stripe's page. */
    async subscribe(headers: Record<string, string>) {
      const page = await must("POST", "/api/v1/billing/checkout", {
        headers,
        body: { plan: "pro", interval: "month" },
      })
      const paid = stripe.store.pay(pageSchema.parse(page.data).url)
      await deliver()
      return paid.subscription
    },

    signUp,
    createRole,
    /** Creates an API key, which only has the permissions of its roles. */
    createKey,
    /** Everything the app logged, one JSON line per record. */
    logs,
    setupToken,

    /** Signs up a user whose only role grants these permissions. */
    async signUpWith(name: string, permissions: readonly string[]) {
      const user = await signUp(name)
      const roleId = await createRole(`${name}-role`, permissions)
      await must("POST", "/api/v1/auth/roles/assignments", {
        headers: admin.session,
        body: { userId: user.id, roleId },
      })
      return { ...user, roleId }
    },

    async createNote(headers: Record<string, string>, body: string) {
      const { data } = await must("POST", "/api/v1/notes", {
        headers,
        body: { body },
      })
      return recordSchema.parse(data).id
    },

    /** The app's API reference, read from the running app. */
    reference,

    /** Breaks the database while the app runs, and returns a function that repairs it. */
    breakDatabase: () => breakDatabase(directory),

    /** Everything the database stores. */
    storedText: () => storedText(directory),
  }
}

export type Server = Awaited<ReturnType<typeof startServer>>
