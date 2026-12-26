#!/usr/bin/env node
// Runs the suites that touch a database on Postgres instead of SQLite, after a
// build. Starts a throwaway server in Docker unless TEST_POSTGRES_URL has one.
// Pass "bun" to run them on Bun.

import { spawn } from "node:child_process"
import { fileURLToPath } from "node:url"

import { startPostgres } from "./postgres-server.mjs"

const suites = [
  "packages/databases/postgres",
  "tests/databases",
  "tests/client",
  "packages/modules/admin",
  "packages/modules/auth",
  "packages/modules/organizations",
  "packages/modules/billing",
  "packages/modules/plan-limits",
  "tests/security",
  "apps/sample",
  "apps/sample-single-tenant",
  "apps/sample-multi-tenant",
]
const onBun = process.argv[2] === "bun"
const command = onBun
  ? ["bun", "test", "--timeout", "60000", "./tests"]
  : ["node", "--test", "--test-timeout=60000", "tests/**/*.test.ts"]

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
  : await startPostgres()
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
