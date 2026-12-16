#!/usr/bin/env node
// Runs every workspace's test suite on Bun instead of Node, after a build.

import { execFileSync, spawnSync } from "node:child_process"
import { dirname } from "node:path"

const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "*.test.ts"],
  { encoding: "utf8" }
)
const workspaces = new Set(
  files
    .split("\n")
    .filter((file) => file.includes("/tests/"))
    .map((file) => dirname(file.slice(0, file.lastIndexOf("/tests/") + 7)))
)

const failed = []
for (const cwd of workspaces) {
  console.log(`\n${cwd}`)
  // Password hashing makes some tests slower than Bun's 5 second default.
  const { status } = spawnSync(
    "bun",
    ["test", "--timeout", "60000", "./tests"],
    { cwd, stdio: "inherit" }
  )
  if (status !== 0) failed.push(cwd)
}
if (failed.length) {
  console.error(`\nFailed on Bun: ${failed.join(", ")}`)
  process.exit(1)
}
