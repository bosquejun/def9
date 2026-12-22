import assert from "node:assert/strict"
import { test, type TestContext } from "node:test"
import { inspect } from "node:util"

import { defineConfig } from "@def9/core"
import { postgres, postgresEnv } from "@def9/postgres"

const secret = "hunter2"

function setUrl(t: TestContext, value?: string) {
  const before = process.env.DEF9_POSTGRES_URL
  t.after(() => {
    if (before === undefined) delete process.env.DEF9_POSTGRES_URL
    else process.env.DEF9_POSTGRES_URL = before
  })
  if (value === undefined) delete process.env.DEF9_POSTGRES_URL
  else process.env.DEF9_POSTGRES_URL = value
}

// Bun's inspect() leaves out some messages, so look at both.
const shown = (error: unknown) =>
  `${String(error)}\n${inspect(error, { depth: null })}`

const configure = (provider = postgres()) =>
  defineConfig({ database: provider, modules: [] })

test("the config needs DEF9_POSTGRES_URL unless it has the address itself", (t) => {
  setUrl(t)
  assert.throws(() => configure(), /DEF9_POSTGRES_URL/)
  configure(postgres({ url: "postgres://localhost/app" }))
  process.env.DEF9_POSTGRES_URL = "postgresql://localhost/app"
  configure()
  assert.ok(postgresEnv.names.includes("DEF9_POSTGRES_URL"))
})

test("a wrong address fails without showing its password", async (t) => {
  for (const address of [
    `mysql://app:${secret}@localhost/app`,
    `postgres://app:${secret}@local host/app`,
    `app:${secret}@localhost`,
  ]) {
    setUrl(t, address)
    assert.throws(
      () => configure(),
      (error) =>
        shown(error).includes("DEF9_POSTGRES_URL") &&
        !shown(error).includes(secret)
    )
    assert.throws(
      () => postgres({ url: address }),
      (error) => !shown(error).includes(secret)
    )
  }
})

test("a server that can't be reached fails without showing the password", async () => {
  // Nothing listens on port 1.
  const provider = postgres({ url: `postgres://app:${secret}@127.0.0.1:1/app` })
  await assert.rejects(
    async () => provider.open(),
    (error) =>
      shown(error).includes("Could not connect to Postgres") &&
      !shown(error).includes(secret)
  )
})
