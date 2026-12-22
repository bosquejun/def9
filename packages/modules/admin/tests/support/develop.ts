import { once } from "node:events"
import { rm } from "node:fs/promises"
import { createServer, type AddressInfo } from "node:net"
import type { TestContext } from "node:test"

import type { AppConfig } from "@def9/core"
import { developAdmin } from "@def9/core/server"

async function freePort() {
  const probe = createServer().listen(0, "localhost")
  await once(probe, "listening")
  const { port } = probe.address() as AddressInfo
  probe.close()
  await once(probe, "close")
  return port
}

/**
 * Serves the admin of the app in `root`, as `def9 develop` does, and returns
 * its address. Removes `root` when the test ends.
 */
export async function develop(t: TestContext, config: AppConfig, root: string) {
  let close: (() => Promise<void>) | undefined
  // Vite writes to the folder while it runs, so it has to stop first. A test
  // that fails to remove the folder would otherwise leave it running for good.
  t.after(async () => {
    await close?.()
    await rm(root, { recursive: true, force: true })
  })
  const server = { port: await freePort(), apiUrl: "http://127.0.0.1:1" }
  const admin = await developAdmin(config, server, root)
  close = admin.close
  return new URL(admin.url)
}
