#!/usr/bin/env node
// Enforces the spacing rule in AGENTS.md: margins, padding and gaps use the
// tokens in DESIGN.md, such as gap-space-small, and never a number.

import { execFileSync } from "node:child_process"
import { existsSync, readFileSync } from "node:fs"

// shadcn's components keep the padding they ship with.
const SHADCN = /^packages\/ui\/src\/components\//
const NUMERIC =
  /(?<![\w-])-?(?:[mp][xytrblse]?|gap(?:-[xy])?|space-[xy])-(?:\[[^\]\s]+\]|\([^)\s]+\)|px\b|(?!0(?![\d.]))\d[\d.]*)/g
const PLAIN_CN = /from "cn"/g

const files = execFileSync(
  "git",
  ["ls-files", "--cached", "--others", "--exclude-standard", "*.tsx"],
  { encoding: "utf8" }
)
  .split("\n")
  .filter((file) => existsSync(file))

const problems = files.flatMap((file) => {
  const pattern = SHADCN.test(file) ? PLAIN_CN : NUMERIC
  return readFileSync(file, "utf8")
    .split("\n")
    .flatMap((line, index) =>
      Array.from(line.matchAll(pattern), ([match]) =>
        pattern === PLAIN_CN
          ? `${file}:${index + 1}: import cn from "@def9/ui/lib/utils"`
          : `${file}:${index + 1}: ${match} isn't a spacing token`
      )
    )
})

// cn() only replaces a token it has been told about.
const read = (file, pattern) =>
  Array.from(readFileSync(file, "utf8").matchAll(pattern), ([, step]) => step)
const styled = read(
  "packages/ui/src/styles/globals.css",
  /--spacing-space-(\w+):/g
)
const merged = read(
  "packages/ui/src/lib/utils.ts",
  /"(x*(?:small|medium|large))"/g
)
if (styled.join() !== merged.join()) {
  problems.push(
    `globals.css has the spacing steps ${styled}, but lib/utils.ts has ${merged}`
  )
}

if (problems.length) {
  console.error(problems.join("\n"))
  console.error(
    "Use a token, such as gap-space-small. DESIGN.md lists them in section 9."
  )
  process.exitCode = 1
}
