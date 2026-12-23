import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth from "@def9/auth"
import { testDatabase, testDb } from "@def9/test-support"

import { admin, startApp } from "./support/app.ts"

type Tables = { auth__users: { searchText: string | null } }
type App = Awaitable<typeof startApp>
type Awaitable<Value> = Value extends (...args: never) => Promise<infer Result>
  ? Result
  : never

async function signIn(app: App) {
  const { cookie } = await app.call("/sign-in", { method: "POST", body: admin })
  return { cookie: cookie!.split(";")[0]! }
}

async function emails(app: App, search: string, headers: { cookie: string }) {
  const { status, body } = await app.call(
    `/users?search=${encodeURIComponent(search)}`,
    { headers }
  )
  assert.equal(status, 200, JSON.stringify(body))
  return (body.data as { email: string }[]).map(({ email }) => email).sort()
}

test("finds users by part of a name or email, whatever the case or accents", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-user-search-"))
  let app = await startApp(auth(), directory)
  try {
    const headers = await signIn(app)
    const created = await app.call("/sign-up", {
      method: "POST",
      body: {
        email: "elodie@acme.test",
        password: "another password",
        name: "Élodie Łęski",
      },
    })
    assert.equal(created.status, 200, JSON.stringify(created.body))

    for (const term of ["ELO", "lesk", "@acme", "  élodie  łęski "]) {
      assert.deepEqual(await emails(app, term, headers), ["elodie@acme.test"])
    }
    // Wildcards are text, and a name never runs into the email.
    for (const term of ["%", "_", "\\", "leski elodie@"]) {
      assert.deepEqual(await emails(app, term, headers), [])
    }
    assert.equal((await emails(app, "", headers)).length, 2)

    // Rows stored before search existed have no copy until the next start.
    await app.close()
    const connection = await testDatabase({ directory }).open()
    try {
      await testDb<Tables>(connection)
        .updateTable("auth__users")
        .set({ searchText: null })
        .execute()
    } finally {
      await connection.close()
    }
    app = await startApp(auth(), directory)
    assert.deepEqual(await emails(app, "lesk", await signIn(app)), [
      "elodie@acme.test",
    ])
  } finally {
    await app.close()
    rmSync(directory, { recursive: true, force: true })
  }
})
