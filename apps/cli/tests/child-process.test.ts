import assert from "node:assert/strict"
import { execFile } from "node:child_process"
import { mkdtemp, rm, writeFile } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"
import { promisify } from "node:util"

import { commandLine } from "../src/commands/child-process.ts"

const exec = promisify(execFile)
const source = new URL("../dist/commands/child-process.js", import.meta.url)

test("starts a command through a shell without a warning from Node", async (t) => {
  const root = await mkdtemp(join(tmpdir(), "def9 shell "))
  t.after(() => rm(root, { recursive: true, force: true }))
  const script = join(root, "start.mjs")
  await writeFile(
    script,
    `import { startChild } from ${JSON.stringify(source.href)}
const { code } = await startChild("npm", ["--version"], { shell: true }).exited
process.exitCode = code`
  )
  const { stdout, stderr } = await exec(process.execPath, [script])
  assert.match(stdout, /^\d+\.\d+\.\d+/)
  assert.doesNotMatch(stderr, /Warning/)
})

test("passes a shell only arguments that it can't misread", () => {
  const install = ["install", "-D", "@def9/cli@0.1.2", "@types/node@~24"]
  assert.deepEqual(commandLine("npm", install, true), [
    "npm install -D @def9/cli@0.1.2 @types/node@~24",
    [],
  ])
  for (const unsafe of ["zod@^4", "zod@>=4", "a b", "x&calc", "%PATH%", ""])
    assert.throws(() => commandLine("npm", ["install", unsafe], true), /pass/)
  // Without a shell, every argument arrives as it is.
  assert.deepEqual(commandLine("npm", ["zod@^4"], false), ["npm", ["zod@^4"]])
})
