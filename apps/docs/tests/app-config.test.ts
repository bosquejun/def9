import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { register } from "../../cli/dist/commands/add.js"
import { configPath, createConfig } from "../../cli/dist/init/files.js"
import { configText } from "../src/lib/app-config.ts"

const modules = ["organizations", "feedback", "admin"] as const

test("the landing page shows the config that the CLI writes", async (t) => {
  const start = process.cwd()
  const folder = await mkdtemp(join(tmpdir(), "def9-config-"))
  t.after(async () => {
    process.chdir(start)
    await rm(folder, { recursive: true, force: true })
  })
  process.chdir(folder)
  await createConfig()
  const starter = await readFile(configPath, "utf8")
  assert.equal(configText([]), starter)

  // Visitors can add modules in any order.
  for (const first of modules)
    for (const second of modules) {
      if (first === second) continue
      const order = [first, second, ...modules].filter(
        (id, index, ids) => ids.indexOf(id) === index
      )
      assert.equal(configText(order), order.reduce(register, starter))
    }
})
