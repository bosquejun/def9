import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createRestAdapter } from "@def9/http"
import type auth from "@def9/auth"
import {
  defineConfig,
  defineLogger,
  type Listener,
  type Module,
} from "@def9/core"
import { createApp } from "@def9/core/server"
import { testDatabase } from "@def9/test-support"

/** The first system admin, which startApp creates unless told not to. */
export const admin = {
  email: "admin@example.test",
  password: "admin password",
}

/**
 * Starts an app with the auth module. Pass a directory to reuse its
 * database across restarts; the caller then removes it.
 */
export async function startApp(
  authModule: ReturnType<typeof auth>,
  shared?: string,
  {
    setup = true,
    modules = [],
    listeners,
  }: {
    setup?: boolean
    modules?: readonly Module[]
    /** With listeners, the test says when jobs run. */
    listeners?: Listener[]
  } = {}
) {
  const directory = shared ?? mkdtempSync(join(tmpdir(), "def9-auth-"))
  let setupToken: string | undefined
  const logs: { level: string; message: string; fields: object }[] = []
  const app = createApp(
    defineConfig({
      logger: defineLogger({
        write(record) {
          logs.push(record)
          setupToken ??= /Setup token: (\S+)$/.exec(record.message)?.[1]
        },
      }),
      database: testDatabase({ directory }),
      modules: [authModule, ...modules],
      ...(listeners && { listeners, jobs: { worker: false } }),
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
    ip?: string
  }
  async function call(
    path: string,
    { method = "GET", body, headers = {}, ip }: RequestOptions = {}
  ) {
    const base = /^\/users\b/.test(path) ? "/api/v1" : "/api/v1/auth"
    const response = await adapter.handle({
      url: `https://example.test${base}${path}`,
      method,
      headers: new Headers(headers),
      body,
      ip,
    })
    return {
      status: response.status,
      cookie: response.headers.get("set-cookie"),
      location: response.headers.get("location"),
      retryAfter: response.headers.get("retry-after"),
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
    /** What the app logged at a level, such as warn. */
    logged: (level: string) => logs.filter((record) => record.level === level),
    async close() {
      await app.close()
      if (!shared) rmSync(directory, { recursive: true, force: true })
    },
  }
}
