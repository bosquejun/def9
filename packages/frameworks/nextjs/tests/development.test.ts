import assert from "node:assert/strict"
import { readFileSync, writeFileSync } from "node:fs"
import { request } from "node:http"
import { join } from "node:path"
import { after, test } from "node:test"
import { setTimeout as delay } from "node:timers/promises"

import { createNextApp } from "./support/next-app.ts"
import { readPage } from "./support/pages.ts"

const app = createNextApp()
after(() => app.remove())

/** Node's fetch won't send a chosen Host. */
function statusFor(url: string, host: string) {
  return new Promise<number | undefined>((resolve, reject) => {
    request(url, { headers: { host } }, (response) => {
      response.resume()
      resolve(response.statusCode)
    })
      .on("error", reject)
      .end()
  })
}

test("next dev starts Def9, and runs new code after an edit", async () => {
  // Development applies migrations itself, so nothing prepared the database.
  const { url, output } = await app.start("dev")
  assert.equal((await fetch(`${url}/api/health`)).status, 200)
  assert.match((await readPage(`${url}/clock`)).text, /Now one /)

  const service = join(app.root, "src/modules/changelog/server/services.ts")
  writeFileSync(
    service,
    readFileSync(service, "utf8").replace('version = "one"', 'version = "two"')
  )
  const clock = `${url}/api/v1/changelogs/read-clock`
  for (const read of [
    async () => (await readPage(`${url}/clock`)).text,
    async () => (await fetch(clock)).text(),
  ]) {
    let text = await read()
    for (let wait = 0; wait < 50 && !/two /.test(text); wait++) {
      await delay(100)
      text = await read()
    }
    assert.match(text, /two /)
  }
  const answers = await Promise.all(
    Array.from({ length: 8 }, async () => (await fetch(clock)).text())
  )
  for (const answer of answers) assert.match(answer, /two /)
  assert.doesNotMatch(output(), /didn't stop cleanly|closed database/i)

  assert.equal(await statusFor(clock, "evil.example"), 403)
})
