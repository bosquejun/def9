import { randomBytes } from "node:crypto"
import { basename, dirname, resolve, sep } from "node:path"
import { setTimeout as delay } from "node:timers/promises"

import { z } from "zod"

import { openBrowser } from "../open-browser.ts"
import {
  createDevServer,
  devServerScript,
  findPort,
  firstDevPort,
} from "./dev-server.ts"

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

const script = devServerScript(
  "developAdmin",
  `console.log("Admin with hot reload at " + server.url)`
)

/**
 * Serves the admin for `def9 develop` in its own process, which outlives the
 * app's restarts so that open pages keep their state. It starts once the app
 * says where it listens, and starts again when the admin's modules change.
 */
export async function createAdminServer(cwd: string) {
  const port = await findPort(firstDevPort, "the admin")
  let current: AdminMessage | undefined
  let opened = false
  const server = createDevServer({
    script,
    port,
    name: "admin",
    onExit: () => (current = undefined),
  })
  const { url } = server

  /** Opens a page once the admin answers, and only the first time it's asked. */
  async function open(page: string) {
    if (opened || new URL(page).origin !== url) return
    opened = true
    const deadline = Date.now() + 60_000
    while (!server.stopping && Date.now() < deadline) {
      try {
        await fetch(url, { signal: AbortSignal.timeout(5_000) })
        if (!server.stopping) openBrowser(page)
        return
      } catch {
        await delay(250)
      }
    }
  }

  return {
    url,
    port,
    /** What the app keeps using as its setup token while this run lasts. */
    token: randomBytes(32).toString("base64url"),
    onMessage(message: unknown) {
      const request = openSchema.safeParse(message)
      if (request.success) return void open(request.data.url)
      const { success, data } = messageSchema.safeParse(message)
      if (!success || JSON.stringify(data) === JSON.stringify(current)) return
      current = data
      server.restart(data.address)
    },
    /** Whether the admin reloads this file itself, so the app needn't restart. */
    reloads(path: string) {
      if (!server.running) return false
      const file = resolve(cwd, path)
      return (current?.entries ?? []).some((entry) => {
        const source = resolve(entry.file)
        // Only an index file has its folder to itself.
        return /^index\.[jt]sx?$/.test(basename(source))
          ? file.startsWith(`${dirname(source)}${sep}`)
          : file === source
      })
    },
    stop: server.stop,
  }
}
