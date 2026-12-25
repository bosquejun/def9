#!/usr/bin/env node
// Runs the Redis and Upstash suites against real servers, after a build.
// Starts throwaway ones in Docker. Pass "bun" to run the suites on Bun.

import { spawnSync } from "node:child_process"
import { fileURLToPath } from "node:url"

import { startRedis } from "./redis-server.mjs"

const command =
  process.argv[2] === "bun"
    ? ["bun", "test", "--timeout", "60000", "./tests"]
    : ["node", "--test", "--test-timeout=60000", "tests/**/*.test.ts"]

const server = await startRedis()
try {
  for (const name of ["redis", "upstash"]) {
    const { status } = spawnSync(command[0], command.slice(1), {
      cwd: fileURLToPath(
        new URL(`../packages/stores/${name}`, import.meta.url)
      ),
      env: {
        ...process.env,
        TEST_REDIS_URL: server.url,
        TEST_UPSTASH_URL: server.restUrl,
        TEST_UPSTASH_TOKEN: server.token,
      },
      stdio: "inherit",
    })
    if (status !== 0) process.exitCode = 1
  }
} finally {
  server.stop()
}
