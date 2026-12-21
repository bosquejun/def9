import assert from "node:assert/strict"
import { mkdtemp, readFile, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import { register } from "../../cli/dist/commands/add.js"
import { configPath, createConfig } from "../../cli/dist/init/files.js"
import { configChange, configFile, configText } from "../src/lib/app-config.ts"

const lines = (file: string) => file.split("\n").map((line) => line.trim())

const modules = ["organizations", "admin"] as const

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
  assert.equal(configFile, configPath)
  assert.equal(configText([]), starter)

  for (const { line } of configChange([]))
    assert.ok(lines(starter).includes(line))

  // Visitors can add modules in any order.
  for (const first of modules)
    for (const second of modules) {
      if (first === second) continue
      const order = [first, second, ...modules].filter(
        (id, index, ids) => ids.indexOf(id) === index
      )
      assert.equal(configText(order), order.reduce(register, starter))

      // The hero shows only the lines the last command changed.
      const before = lines(order.slice(0, -1).reduce(register, starter))
      const after = lines(order.reduce(register, starter))
      const change = configChange(order)
      const signed = (sign: string) =>
        change.filter((part) => part.sign === sign).map(({ line }) => line)
      assert.deepEqual(
        signed("+"),
        after.filter((line) => !before.includes(line))
      )
      assert.deepEqual(
        signed("-"),
        before.filter((line) => !after.includes(line))
      )
    }
})
