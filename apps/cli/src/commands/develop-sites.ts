import { relative, resolve, sep } from "node:path"

import { z } from "zod"

import { createDevServer, devServerScript, findPort } from "./dev-server.ts"

/** Sent by the app once it listens, with every module's site. */
const messageSchema = z.object({
  type: z.literal("def9:sites"),
  address: z.url(),
  sites: z.array(
    z.object({ id: z.string(), path: z.string(), root: z.string() })
  ),
})

const script = devServerScript(
  "developSites",
  `for (const url of server.urls) console.log("Site with hot reload at " + url)`
)

/** Serves the modules' sites for `def9 develop`, when the app has any. */
export async function createSiteServer(cwd: string, firstPort: number) {
  let current: z.infer<typeof messageSchema> | undefined
  const server = createDevServer({
    script,
    port: await findPort(firstPort, "the modules' sites"),
    name: "site",
    onExit: () => (current = undefined),
  })

  return {
    url: server.url,
    onMessage(message: unknown) {
      const { success, data } = messageSchema.safeParse(message)
      if (!success || JSON.stringify(data) === JSON.stringify(current)) return
      current = data
      server.restart(data.sites.length ? data.address : undefined)
    },
    /** Whether a site reloads this file itself, so the app needn't restart. */
    reloads(path: string) {
      if (!server.running) return false
      const file = resolve(cwd, path)
      return (current?.sites ?? []).some(({ root }) => {
        const inside = relative(root, file)
        return inside !== ".." && !inside.startsWith(`..${sep}`)
      })
    },
    stop: server.stop,
  }
}
