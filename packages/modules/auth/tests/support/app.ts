import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createRestAdapter } from "@def9/http"
import { sqlite } from "@def9/sqlite"
import type auth from "@def9/auth"
import { defineConfig, defineLogger, type Module } from "def9"
import { createApp } from "def9/server"

/** The first system admin, which startApp creates unless told not to. */
export const admin = {
  email: "admin@example.test",
  password: "admin password",
}

/**
 * Starts an app with the auth module on SQLite. Pass a directory to reuse its
 * database across restarts; the caller then removes it.
 */
export async function startApp(
  authModule: ReturnType<typeof auth>,
  shared?: string,
  {
    setup = true,
    modules = [],
  }: { setup?: boolean; modules?: readonly Module[] } = {}
) {
  const directory = shared ?? mkdtempSync(join(tmpdir(), "def9-auth-"))
  let setupToken: string | undefined
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write({ message }) {
          setupToken ??= /Setup token: (\S+)$/.exec(message)?.[1]
        },
      }),
      database: sqlite({ filename: join(directory, "app.sqlite") }),
      modules: [authModule, ...modules],
    })
  )
  await app.start()
  const errors: unknown[] = []
  const [adapter] = app.modules.map((runner) =>
    createRestAdapter(runner, { onError: (error) => errors.push(error) })
  )
  type RequestOptions = {
    method?: string
    body?: unknown
    headers?: Record<string, string>
  }
  async function call(
    path: string,
    { method = "GET", body, headers = {} }: RequestOptions = {}
  ) {
    const base = /^\/users\b/.test(path) ? "/api/v1" : "/api/v1/auth"
    const response = await adapter.handle(
      new Request(`https://example.test${base}${path}`, {
        method,
        headers: body
          ? { ...headers, "content-type": "application/json" }
          : headers,
        body: body ? JSON.stringify(body) : undefined,
      })
    )
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie"),
      location: response.headers.get("location"),
      body: JSON.parse(await response.text()),
    }
  }
  if (setup && setupToken) {
    const body = { ...admin, token: setupToken }
    const { status } = await call("/setup", { method: "POST", body })
    if (status !== 200) throw new Error(`Setup failed with status ${status}`)
  }
  return {
    app,
    call,
    /** The token Def9 logged for first-admin setup, if it logged one. */
    setupToken,
    /** Errors the REST adapter reported behind 500 responses. */
    errors,
    async close() {
      await app.close()
      if (!shared) rmSync(directory, { recursive: true, force: true })
    },
  }
}
