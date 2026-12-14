import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"

import { createRestAdapter } from "@def9/http"
import { sqlite } from "@def9/sqlite"
import type auth from "@def9/auth"
import { defineConfig } from "def9"
import { createApp } from "def9/server"

/**
 * Starts an app with the auth module on SQLite. Pass a directory to reuse its
 * database across restarts; the caller then removes it.
 */
export async function startApp(
  authModule: ReturnType<typeof auth>,
  shared?: string
) {
  const directory = shared ?? mkdtempSync(join(tmpdir(), "def9-auth-"))
  const app = createApp(
    defineConfig({
      database: sqlite({ filename: join(directory, "app.sqlite") }),
      modules: [authModule],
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
    const response = await adapter.handle(
      new Request(`https://example.test/api/v1/auth${path}`, {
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
      body: JSON.parse(await response.text()),
    }
  }
  return {
    call,
    /** Errors the REST adapter reported behind 500 responses. */
    errors,
    async close() {
      await app.close()
      if (!shared) rmSync(directory, { recursive: true, force: true })
    },
  }
}
