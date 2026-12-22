import {
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import type { TestContext } from "node:test"

import auth, { basic, bearer, session } from "@def9/auth"
import { defineConfig, defineLogger } from "@def9/core"
import { createApp } from "@def9/core/server"
import { fastify } from "@def9/fastify"
import { responseEnvelopeSchema } from "@def9/http"
import organizations from "@def9/organizations"
import { sqlite } from "@def9/sqlite"
import { z } from "zod"

import { noteHandlers, notes } from "./notes.ts"
import { readReference } from "./reference.ts"

export const password = "a long enough password"
const setupToken = "setup-token-for-the-security-tests-only"

const sessionSchema = z.object({ user: z.object({ id: z.string() }) })
const keySchema = z.object({ id: z.string(), key: z.string() })
const recordSchema = z.object({ id: z.string() })

type CallOptions = {
  headers?: Record<string, string>
  /** Sent as JSON. */
  body?: unknown
  /** Sent as it is, as `application/json` unless the headers say otherwise. */
  raw?: string
}

/**
 * Starts a real app on its own port and SQLite file, and creates its admin.
 * Turn limits off to send more requests than the rate limits allow, or setup
 * off to create the admin in the test. Turn tenants on to make the app
 * multi-tenant.
 */
export async function startServer(
  t: TestContext,
  {
    limits = true,
    setup = true,
    tenants = false,
  }: { limits?: boolean; setup?: boolean; tenants?: boolean } = {}
) {
  const directory = mkdtempSync(join(tmpdir(), "def9-security-"))
  const logs: string[] = []
  const app = createApp(
    defineConfig({
      framework: fastify({ port: 0, scalar: true }),
      database: sqlite({ filename: join(directory, "app.sqlite") }),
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
        auth({ strategies: [session(), bearer(), basic()], setupToken }),
        notes(),
        ...(tenants ? [organizations()] : []),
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

  async function createRole(name: string, permissions: readonly string[]) {
    const headers = admin.session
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

  return {
    call,
    must,
    admin,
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

    /** Overwrites the database file while the app runs, and returns a function that puts it back. */
    breakDatabase() {
      const file = join(directory, "app.sqlite")
      const original = readFileSync(file)
      // Written in place, because the app keeps the file open.
      writeFileSync(file, Buffer.alloc(original.length, "x"))
      return () => writeFileSync(file, original)
    },

    /** The raw bytes of the database, including writes not yet merged into it. */
    databaseBytes: () =>
      readdirSync(directory)
        .map((name) => readFileSync(join(directory, name), "latin1"))
        .join("\n"),
  }
}

export type Server = Awaited<ReturnType<typeof startServer>>
