import assert from "node:assert/strict"
import { spawn } from "node:child_process"
import { once } from "node:events"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import { defineConfig } from "@def9/core"
import { createApp } from "@def9/core/server"

import { feedback, handlers } from "./support/feedback.ts"

const server = fileURLToPath(new URL("./support/run-app.ts", import.meta.url))
// Windows has no signals to send, and ends the process at once instead.
const skip = process.platform === "win32"

/** Runs an app in its own process, since run() ends the one it is in. */
async function stopApp(mode: string, waitFor: string) {
  const child = spawn(process.execPath, [server, mode])
  let output = ""
  let signaled = false
  const read = (chunk: Buffer) => {
    output += chunk
    if (signaled || !output.includes(waitFor)) return
    signaled = true
    child.kill("SIGTERM")
  }
  child.stdout.on("data", read)
  child.stderr.on("data", read)
  const [code, signal] = await once(child, "close")
  return { code, signal, output }
}

test("run closes the app on a signal and exits", { skip }, async () => {
  const { code, output } = await stopApp("ok", "listening at http://test")
  assert.equal(code, 0, output)
  assert.match(output, /closed framework/)
})

test("run closes an app that is still starting", { skip }, async () => {
  const { code, output } = await stopApp("slow", "starting")
  assert.equal(code, 0, output)
  assert.match(output, /closed framework/)
})

test("run reports a failed shutdown", { skip }, async () => {
  const { code, output } = await stopApp("broken", "listening at http://test")
  assert.equal(code, 1, output)
  assert.match(output, /Def9 shutdown failed/)
})

test("start leaves the process's signals alone", async () => {
  const count = () =>
    process.listenerCount("SIGTERM") + process.listenerCount("SIGINT")
  const before = count()
  const app = createApp(defineConfig({ modules: [feedback] }), handlers)
  await app.start()
  assert.equal(count(), before)
  await app.close()
})
