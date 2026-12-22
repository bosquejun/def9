#!/usr/bin/env node
// Runs the suites that touch a database on Postgres instead of SQLite, after a
// build. Starts a throwaway server in Docker unless TEST_POSTGRES_URL has one.
// Pass "bun" to run them on Bun.

import { execFileSync, spawn } from "node:child_process"
import { randomBytes } from "node:crypto"
import { fileURLToPath } from "node:url"

const image =
  "postgres:17-alpine@sha256:84962f84a57fd2e6333de040999ad81cb6497e10bbf428579955fec06c5db325"
const suites = [
  "packages/databases/postgres",
  "tests/databases",
  "packages/modules/auth",
  "packages/modules/organizations",
  "tests/security",
  "apps/sample",
]
const onBun = process.argv[2] === "bun"
const command = onBun
  ? ["bun", "test", "--timeout", "60000", "./tests"]
  : ["node", "--test", "--test-timeout=60000", "tests/**/*.test.ts"]

const docker = (...args) =>
  execFileSync("docker", args, { encoding: "utf8" }).trim()

/** Starts a server that forgets everything when it stops. */
async function startServer() {
  const password = randomBytes(16).toString("hex")
  const container = docker(
    "run",
    "--detach",
    "--rm",
    "--publish=127.0.0.1::5432",
    `--env=POSTGRES_PASSWORD=${password}`,
    "--tmpfs=/var/lib/postgresql/data",
    image,
    // Safe here, because nothing has to survive a crash.
    ...["-c", "fsync=off", "-c", "max_connections=300"]
  )
  const stop = () => docker("stop", "--time=1", container)
  try {
    const [address] = docker("port", container, "5432").split("\n")
    const deadline = Date.now() + 30_000
    // The image restarts the server once, and only then listens on TCP.
    while (true) {
      try {
        docker("exec", container, "pg_isready", "--host=127.0.0.1", "--quiet")
        break
      } catch (error) {
        if (Date.now() > deadline) throw error
        await new Promise((resolve) => setTimeout(resolve, 200))
      }
    }
    return { url: `postgres://postgres:${password}@${address}/postgres`, stop }
  } catch (error) {
    stop()
    throw error
  }
}

/** Runs one suite, and prints its output in one piece. */
function run(suite, url) {
  return new Promise((resolve) => {
    const child = spawn(command[0], command.slice(1), {
      cwd: fileURLToPath(new URL(`../${suite}`, import.meta.url)),
      env: { ...process.env, TEST_POSTGRES_URL: url },
    })
    const output = []
    child.stdout.on("data", (chunk) => output.push(chunk))
    child.stderr.on("data", (chunk) => output.push(chunk))
    child.on("error", (error) => output.push(Buffer.from(String(error))))
    child.on("close", (code) => {
      console.log(`\n${suite}\n${Buffer.concat(output)}`)
      resolve(code === 0)
    })
  })
}

const server = process.env.TEST_POSTGRES_URL
  ? { url: process.env.TEST_POSTGRES_URL, stop() {} }
  : await startServer()
const failed = []
try {
  // Two at a time, because each suite already runs its files side by side.
  const waiting = [...suites]
  await Promise.all(
    [1, 2].map(async () => {
      for (let suite; (suite = waiting.shift());)
        if (!(await run(suite, server.url))) failed.push(suite)
    })
  )
} finally {
  server.stop()
}
if (failed.length) {
  console.error(`\nFailed on Postgres: ${failed.join(", ")}`)
  process.exitCode = 1
}
