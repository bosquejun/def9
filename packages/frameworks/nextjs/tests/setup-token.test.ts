import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { join } from "node:path"
import { after, test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import { createNextApp } from "./support/next-app.ts"
import { admin, postJson, readPage } from "./support/pages.ts"

const app = createNextApp()
after(() => app.remove())

const tokens = (output: string) =>
  Array.from(output.matchAll(/Setup token: (\S+)/g), ([, token]) => token)

test("the setup token stays the same while an app is developed", async () => {
  const more = { DEF9_AUTH_SETUP_TOKEN: undefined }
  const first = await app.start("dev", more)
  await readPage(`${first.url}/clock`)
  // Compiling the API starts Def9 again, and so does an edit.
  await fetch(`${first.url}/api/health`)
  const service = join(app.root, "src/modules/changelog/server/services.ts")
  writeFileSync(
    service,
    readFileSync(service, "utf8").replace('version = "one"', 'version = "two"')
  )
  let text = ""
  for (let wait = 0; wait < 50 && !/two /.test(text); wait++) {
    await delay(100)
    text = (await readPage(`${first.url}/clock`)).text
  }
  assert.match(text, /two /)

  const [token, ...later] = tokens(first.output())
  assert.ok(token && later.length >= 2, first.output())
  assert.deepEqual([...new Set(later)], [token])

  const second = await app.start("dev", more)
  await fetch(`${second.url}/api/health`)
  assert.deepEqual([...new Set(tokens(second.output()))], [token])

  const setup = `${second.url}/api/v1/auth/setup`
  assert.equal((await postJson(setup, { token, ...admin })).status, 200)
})
