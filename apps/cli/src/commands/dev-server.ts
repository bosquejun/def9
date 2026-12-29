import { createServer } from "node:net"

import { status } from "../progress.ts"
import { startAppScript } from "./app-script.ts"
import type { startChild } from "./child-process.ts"

/** The app's own port is 39490. */
export const firstDevPort = 39491

function isFree(port: number) {
  return new Promise<boolean>((done) => {
    const probe = createServer()
    probe.once("error", () => done(false))
    probe.listen(port, "localhost", () => probe.close(() => done(true)))
  })
}

export async function findPort(first: number, what: string) {
  for (let port = first; port < first + 100; port++) {
    if (await isFree(port)) return port
  }
  throw new Error(
    `No port is free between ${first} and ${first + 99} for ${what}.`
  )
}

/**
 * Runs a script for `def9 develop` in its own process, which outlives the
 * app's restarts so that open pages keep their state.
 */
export function createDevServer({
  script,
  port,
  name,
  onExit,
}: {
  script: string
  port: number
  /** What the server is for, as in "The admin server exited". */
  name: string
  /** Called when the process ends without being asked to. */
  onExit(): void
}) {
  let child: ReturnType<typeof startChild> | undefined
  let starting = Promise.resolve()
  let stopping = false

  async function replace(address: string | undefined) {
    const previous = child
    child = undefined
    await previous?.stop()
    if (stopping || address === undefined) return
    const next = startAppScript(script, [String(port), address])
    child = next
    void next.exited.then(({ code, signal }) => {
      if (child !== next || stopping) return
      child = undefined
      onExit()
      status(
        `The ${name} server exited (${code ?? signal}). It starts again with the app.`,
        "warning",
        process.stderr
      )
    })
  }

  return {
    url: `http://localhost:${port}`,
    get running() {
      return child !== undefined
    },
    get stopping() {
      return stopping
    },
    /** Starts it for the app at an address, or only stops it without one. */
    restart(address?: string) {
      starting = starting.then(() => replace(address))
    },
    async stop() {
      stopping = true
      await starting
      await child?.stop()
    },
  }
}

/** Script that runs until it is stopped, for what `start` returns. */
export const devServerScript = (start: string, announce: string) => `
const core = await import("@def9/core/server")
const [, port, apiUrl] = process.argv
const server = await core.${start}(config, { port: Number(port), apiUrl })
for (const signal of ["SIGINT", "SIGTERM"]) {
  process.once(signal, () => server.close().finally(() => process.exit()))
}
${announce}
`
