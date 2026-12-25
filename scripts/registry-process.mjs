// Runs the local package registry beside a check.
import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"

/** Serves this checkout's packages, and `nextVersion` as a pretend release. */
export async function startRegistry(nextVersion) {
  const child = spawn(process.execPath, [
    fileURLToPath(new URL("./local-registry.mjs", import.meta.url)),
    "0",
    nextVersion,
  ])
  child.stderr.pipe(process.stderr)
  for await (const chunk of child.stdout) {
    const url = /http:\/\/127\.0\.0\.1:\d+\//.exec(chunk)?.[0]
    if (url) return { url, stop: () => child.kill() }
  }
  throw new Error("The local registry didn't start. Run bun run build first.")
}
