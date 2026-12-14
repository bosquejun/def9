#!/usr/bin/env node
// Enforces the monorepo file size rule in AGENTS.md: source and test files
// stay at or under MAX_LINES. Split larger files into folders by concern.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

const MAX_LINES = 500
const EXTENSIONS = /\.(?:[cm]?[jt]sx?|css)$/

// Files over the limit that are scheduled to be split. Shrink this list only.
const PENDING_SPLIT = new Set([])

const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard"],
  { encoding: "utf8" }
)
  .split("\n")
  .filter((file) => EXTENSIONS.test(file) && existsSync(file))

const violations = []
const pending = []
for (const file of files) {
  const text = readFileSync(file, "utf8")
  const lines = text.split("\n").length - (text.endsWith("\n") ? 1 : 0)
  if (lines <= MAX_LINES) continue
  ;(PENDING_SPLIT.has(file) ? pending : violations).push({ file, lines })
}

for (const { file, lines } of pending) {
  console.warn(`pending split: ${file} has ${lines} lines (max ${MAX_LINES})`)
}
for (const file of PENDING_SPLIT) {
  if (!pending.some((entry) => entry.file === file)) {
    console.warn(`${file} is within the limit; remove it from PENDING_SPLIT`)
  }
}
if (violations.length) {
  for (const { file, lines } of violations) {
    console.error(`${file}: ${lines} lines (max ${MAX_LINES})`)
  }
  console.error(
    "Split these files into folders by concern. See AGENTS.md for the rule."
  )
  process.exitCode = 1
}
