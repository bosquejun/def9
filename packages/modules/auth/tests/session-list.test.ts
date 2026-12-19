import assert from "node:assert/strict"
import { mkdtempSync, rmSync } from "node:fs"
import { tmpdir } from "node:os"
import { join } from "node:path"
import { test } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import { sqlite } from "@def9/sqlite"

import { admin, startApp } from "./support/app.ts"
import { rewindSessionDetails } from "./support/rewind.ts"

const laptop = "Mozilla/5.0 (Macintosh) Laptop"
const phone = "Mozilla/5.0 (iPhone) Phone"

type App = Awaited<ReturnType<typeof startApp>>

async function signIn(app: App, userAgent: string, ip = "203.0.113.7") {
  const { status, cookie } = await app.call("/sign-in", {
    method: "POST",
    body: admin,
    headers: { "user-agent": userAgent },
    ip,
  })
  assert.equal(status, 200)
  return cookie!.split(";")[0]
}

test("a user lists their own sessions, with the device and which one is current", async () => {
  const app = await startApp(auth())
  try {
    const onLaptop = await signIn(app, laptop)
    const onPhone = await signIn(app, phone, "198.51.100.2")
    const { status, body } = await app.call("/sessions", {
      headers: { cookie: onLaptop },
    })
    assert.equal(status, 200)
    const mine = body.data as {
      id: string
      current: boolean
      ip: string | null
      userAgent: string | null
    }[]
    // The setup session too, which has no device recorded by the test helper.
    assert.equal(mine.length, 3)
    const current = mine.filter((entry) => entry.current)
    assert.equal(current.length, 1)
    assert.equal(current[0].userAgent, laptop)
    assert.equal(current[0].ip, "203.0.113.7")
    assert.match(current[0].id, /^ses_/)
    assert.ok(mine.some((entry) => entry.userAgent === phone))
    assert.equal("tokenHash" in current[0], false)

    const fromPhone = await app.call("/sessions", {
      headers: { cookie: onPhone },
    })
    const phoneEntry = (fromPhone.body.data as typeof mine).find(
      (entry) => entry.current
    )
    assert.equal(phoneEntry?.userAgent, phone)
    assert.equal((await app.call("/sessions")).status, 401)
  } finally {
    await app.close()
  }
})

test("revoking a session signs it out, and only the owner can revoke it", async () => {
  const app = await startApp(auth())
  try {
    const onLaptop = await signIn(app, laptop)
    const onPhone = await signIn(app, phone)
    const list = async (cookie: string) =>
      (await app.call("/sessions", { headers: { cookie } })).body.data as {
        id: string
        current: boolean
        userAgent: string | null
      }[]
    const phoneId = (await list(onPhone)).find((entry) => entry.current)!.id

    const someone = await app.call("/sign-up", {
      method: "POST",
      body: { email: "eve@example.test", password: "another password" },
    })
    const eve = someone.cookie!.split(";")[0]
    const theirs = await app.call(`/sessions/${phoneId}`, {
      method: "DELETE",
      headers: { cookie: eve },
    })
    assert.equal(theirs.status, 404)
    assert.equal(theirs.body.error.code, "SESSION_NOT_FOUND")
    const missing = await app.call("/sessions/ses_missing", {
      method: "DELETE",
      headers: { cookie: onLaptop },
    })
    assert.equal(missing.status, 404)
    const still = await app.call("/session", { headers: { cookie: onPhone } })
    assert.equal(still.status, 200)

    const revoked = await app.call(`/sessions/${phoneId}`, {
      method: "DELETE",
      headers: { cookie: onLaptop },
    })
    assert.equal(revoked.status, 200)
    assert.deepEqual(revoked.body.data, { id: phoneId })
    assert.equal(revoked.cookie, null)
    const gone = await app.call("/session", { headers: { cookie: onPhone } })
    assert.equal(gone.status, 401)
    assert.ok((await list(onLaptop)).every((entry) => entry.id !== phoneId))

    const laptopId = (await list(onLaptop)).find((entry) => entry.current)!.id
    const self = await app.call(`/sessions/${laptopId}`, {
      method: "DELETE",
      headers: { cookie: onLaptop },
    })
    assert.equal(self.status, 200)
    assert.match(self.cookie ?? "", /^__Host-def9_session=;/)
    const out = await app.call("/session", { headers: { cookie: onLaptop } })
    assert.equal(out.status, 401)
  } finally {
    await app.close()
  }
})

test("revoking the other sessions keeps the current one", async () => {
  const app = await startApp(auth({ strategies: [session(), bearer()] }))
  try {
    const onLaptop = await signIn(app, laptop)
    const onPhone = await signIn(app, phone)
    const revoked = await app.call("/sessions/revoke-others", {
      method: "POST",
      body: {},
      headers: { cookie: onLaptop },
    })
    assert.equal(revoked.status, 200)
    // The phone and the session setup started.
    assert.deepEqual(revoked.body.data, { revoked: 2 })
    assert.equal(
      (await app.call("/session", { headers: { cookie: onPhone } })).status,
      401
    )
    assert.equal(
      (await app.call("/session", { headers: { cookie: onLaptop } })).status,
      200
    )

    const { data: key } = await app.app
      .api(auth)
      .asSystem("test")
      .createApiKey({ name: "robot" })
    const byKey = await app.call("/sessions", {
      headers: { authorization: `Bearer ${key.key}` },
    })
    assert.equal(byKey.status, 403)
    assert.equal(byKey.body.error.code, "SIGN_IN_REQUIRED")
  } finally {
    await app.close()
  }
})

test("sessions started before session details existed keep working and get an ID", async () => {
  const directory = mkdtempSync(join(tmpdir(), "def9-sessions-"))
  try {
    const before = await startApp(auth(), directory)
    const cookie = await signIn(before, laptop)
    await before.close()

    const connection = await sqlite({
      filename: join(directory, "app.sqlite"),
    }).open()
    try {
      await rewindSessionDetails(connection)
    } finally {
      await connection.close()
    }

    const after = await startApp(auth(), directory)
    try {
      assert.equal(
        (await after.call("/session", { headers: { cookie } })).status,
        200
      )
      const { body } = await after.call("/sessions", { headers: { cookie } })
      const current = (
        body.data as { id: string; current: boolean; userAgent: null }[]
      ).find((entry) => entry.current)
      assert.match(current?.id ?? "", /^ses_/)
      assert.equal(current?.userAgent, null)
    } finally {
      await after.close()
    }
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
