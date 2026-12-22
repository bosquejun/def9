import assert from "node:assert/strict"
import { existsSync } from "node:fs"
import { mkdtemp, rm } from "node:fs/promises"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test, type TestContext } from "node:test"

import { defineConfig } from "@def9/core"
import { sqlite, sqliteEnv } from "@def9/sqlite"

/** Opens the provider from a fresh working directory and returns that directory. */
async function opens(
  t: TestContext,
  provider: () => ReturnType<typeof sqlite>
) {
  const root = await mkdtemp(join(tmpdir(), "def9-sqlite-env-"))
  t.after(() => rm(root, { recursive: true, force: true }))
  const workingDirectory = process.cwd()
  process.chdir(root)
  try {
    const connection = await provider().open()
    await connection.close()
  } finally {
    process.chdir(workingDirectory)
  }
  return root
}

test("sqlite() defaults to .data/app.sqlite and declares DEF9_SQLITE_PATH", async (t) => {
  assert.equal(sqlite().env, sqliteEnv)
  const root = await opens(t, () => sqlite())
  assert.ok(existsSync(join(root, ".data/app.sqlite")))
})

test("DEF9_SQLITE_PATH sets the file unless the config names one", async (t) => {
  t.after(() => delete process.env.DEF9_SQLITE_PATH)
  process.env.DEF9_SQLITE_PATH = "custom/env.sqlite"
  const root = await opens(t, () => sqlite())
  assert.ok(existsSync(join(root, "custom/env.sqlite")))
  const explicit = await opens(t, () => sqlite({ filename: "named.sqlite" }))
  assert.ok(existsSync(join(explicit, "named.sqlite")))
  assert.ok(!existsSync(join(explicit, "custom/env.sqlite")))
})

test("the config check covers DEF9_SQLITE_PATH", (t) => {
  t.after(() => delete process.env.DEF9_SQLITE_PATH)
  assert.deepEqual(sqliteEnv.check({ DEF9_SQLITE_PATH: "x.sqlite" }), [])
  // Declared, so a set value never triggers the undeclared-variable warning.
  assert.ok(sqliteEnv.names.includes("DEF9_SQLITE_PATH"))
  process.env.DEF9_SQLITE_PATH = "x.sqlite"
  assert.doesNotThrow(() => defineConfig({ database: sqlite(), modules: [] }))
})
