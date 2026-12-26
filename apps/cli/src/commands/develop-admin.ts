import { randomBytes } from "node:crypto"
import { createServer } from "node:net"
import { basename, dirname, resolve, sep } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { z } from "zod"

import { openBrowser } from "../open-browser.ts"
import { status } from "../progress.ts"
import { startAppScript } from "./app-script.ts"
import type { startChild } from "./child-process.ts"

/** Sent by the app once it listens, when it has an admin. */
const messageSchema = z.object({
  type: z.literal("def9:admin"),
  address: z.url(),
  path: z.string(),
  options: z.unknown().optional(),
  entries: z.array(z.object({ id: z.string(), file: z.string() })),
})
/** Sent by the app to show a page of its admin, such as the first setup. */
const openSchema = z.object({ type: z.literal("def9:open"), url: z.url() })
type AdminMessage = z.infer<typeof messageSchema>

const firstPort = 39491

function isFree(port: number) {
  return new Promise<boolean>((done) => {
    const probe = createServer()
    probe.once("error", () => done(false))
    probe.listen(port, "localhost", () => probe.close(() => done(true)))
  })
}

async function findPort() {
  for (let port = firstPort; port < firstPort + 100; port++) {
    if (await isFree(port)) return port
  }
  throw new Error(
    `No port is free between ${firstPort} and ${firstPort + 99} for the admin.`
  )
}

const script = `
const { developAdmin } = await import("@def9/core/server")
const [, port, apiUrl] = process.argv
const { url, close } = await developAdmin(config, { port: Number(port), apiUrl })
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => close().finally(() => process.exit()))
}
console.log("Admin with hot reload at " + url)
`

/**
 * Serves the admin for `def9 develop` in its own process, which outlives the
 * app's restarts so that open pages keep their state. It starts once the app
 * says where it listens, and starts again when the admin's modules change.
 */
export async function createAdminServer(cwd: string) {
  const port = await findPort()
  let current: AdminMessage | undefined
  let child: ReturnType<typeof startChild> | undefined
  let starting = Promise.resolve()
  let stopping = false
  let opened = false
  const url = `http://localhost:${port}`

  /** Opens a page once the admin answers, and only the first time it's asked. */
  async function open(page: string) {
    if (opened || new URL(page).origin !== url) return
    opened = true
    const deadline = Date.now() + 60_000
    while (!stopping && Date.now() < deadline) {
      try {
        await fetch(url, { signal: AbortSignal.timeout(5_000) })
        if (!stopping) openBrowser(page)
        return
      } catch {
        await delay(250)
      }
    }
  }

  async function restart({ address }: AdminMessage) {
    const previous = child
    child = undefined
    await previous?.stop()
    if (stopping) return
    const next = startAppScript(script, [String(port), address])
    child = next
    void next.exited.then(({ code, signal }) => {
      if (child !== next || stopping) return
      child = undefined
      current = undefined
      status(
        `The admin server exited (${code ?? signal}). It starts again with the app.`,
        "warning",
        process.stderr
      )
    })
  }

  return {
    url,
    /** What the app keeps using as its setup token while this run lasts. */
    token: randomBytes(32).toString("base64url"),
    onMessage(message: unknown) {
      const request = openSchema.safeParse(message)
      if (request.success) return void open(request.data.url)
      const { success, data } = messageSchema.safeParse(message)
      if (!success || JSON.stringify(data) === JSON.stringify(current)) return
      current = data
      starting = starting.then(() => restart(data))
    },
    /** Whether the admin reloads this file itself, so the app needn't restart. */
    reloads(path: string) {
      if (!child) return false
      const file = resolve(cwd, path)
      return (current?.entries ?? []).some((entry) => {
        const source = resolve(entry.file)
        // Only an index file has its folder to itself.
        return /^index\.[jt]sx?$/.test(basename(source))
          ? file.startsWith(`${dirname(source)}${sep}`)
          : file === source
      })
    },
    async stop() {
      stopping = true
      await starting
      await child?.stop()
    },
  }
}
