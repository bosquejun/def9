import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { basic, session } from "@def9/auth"

import { admin, startApp } from "./support/app.ts"

type Server = Awaited<ReturnType<typeof startApp>>

const signIn = (
  { call }: Server,
  email: string,
  password: string,
  ip?: string
) => call("/sign-in", { method: "POST", body: { email, password }, ip })
const ada = { email: "ada@example.test", password: "correct horse" }

test("sign-in refuses after ten wrong passwords for an email from one address", async () => {
  const server = await startApp(auth())
  try {
    await server.call("/sign-up", { method: "POST", body: ada })
    const ip = "192.0.2.1"
    // Right passwords never count, and clear the wrong ones before them.
    for (let count = 0; count < 9; count++) {
      await signIn(server, ada.email, "wrong password", ip)
    }
    assert.equal(
      (await signIn(server, ada.email, ada.password, ip)).status,
      200
    )
    // Sent together, so none can be checked before the others are counted.
    const burst = await Promise.all(
      Array.from({ length: 15 }, () =>
        signIn(server, ada.email, "wrong password", ip)
      )
    )
    assert.equal(burst.filter(({ status }) => status === 401).length, 10)
    const blocked = await signIn(server, "ADA@example.test", ada.password, ip)
    assert.equal(blocked.status, 429)
    assert.equal(blocked.body.error.code, "RATE_LIMITED")
    const seconds = Number(blocked.retryAfter)
    assert.ok(seconds > 0 && seconds <= 900)

    // The owner can still sign in elsewhere, and others from the same address.
    const elsewhere = await signIn(
      server,
      ada.email,
      ada.password,
      "198.51.100.7"
    )
    assert.equal(elsewhere.status, 200)
    const other = await signIn(server, admin.email, admin.password, ip)
    assert.equal(other.status, 200)

    // An email nobody has is refused in the same way.
    for (let count = 0; count < 10; count++) {
      await signIn(server, "nobody@example.test", "wrong password", ip)
    }
    const unknown = await signIn(server, "nobody@example.test", "x", ip)
    assert.equal(unknown.status, 429)
    assert.deepEqual(server.errors, [])
  } finally {
    await server.close()
  }
})

test("sign-in limits one address across emails, and one email across addresses", async () => {
  const server = await startApp(
    auth({
      strategies: [session(), basic()],
      signInLimits: {
        emailAndIp: { max: 2, window: "15m" },
        ip: { max: 4, window: "15m" },
        email: { max: 4, window: "1h" },
      },
    })
  )
  try {
    await server.call("/sign-up", { method: "POST", body: ada })
    // One address: after four wrong passwords it can't try any email.
    for (const email of ["a", "a", "b", "b"]) {
      const { status } = await signIn(
        server,
        `${email}@example.test`,
        "x",
        "192.0.2.1"
      )
      assert.equal(status, 401)
    }
    assert.equal(
      (await signIn(server, admin.email, admin.password, "192.0.2.1")).status,
      429
    )

    // A blocked address can't use up the email's own limit.
    for (let count = 0; count < 20; count++) {
      await signIn(server, ada.email, "x", "192.0.2.2")
    }
    assert.equal(
      (await signIn(server, ada.email, ada.password, "192.0.2.3")).status,
      200
    )

    // Basic credentials add to the same counters.
    const authorization = (password: string) =>
      `Basic ${Buffer.from(`${ada.email}:${password}`).toString("base64")}`
    const basicCall = (password: string, ip: string) =>
      server.call("/session", {
        headers: { authorization: authorization(password) },
        ip,
      })
    for (let count = 0; count < 2; count++) {
      assert.equal((await basicCall("x", "192.0.2.4")).status, 401)
    }
    assert.equal((await basicCall(ada.password, "192.0.2.4")).status, 429)
    // Four wrong passwords in all: the email is now refused from anywhere.
    const everywhere = await signIn(
      server,
      ada.email,
      ada.password,
      "192.0.2.5"
    )
    assert.equal(everywhere.status, 429)
  } finally {
    await server.close()
  }
})

test("sign-up, password resets and changes are limited too", async () => {
  const server = await startApp(auth())
  try {
    const ip = "192.0.2.1"
    const signedUp = await server.call("/sign-up", {
      method: "POST",
      body: ada,
    })
    const headers = { cookie: signedUp.cookie?.split(";")[0] ?? "" }
    const repeat = async (
      times: number,
      path: string,
      body: object,
      options: object = {}
    ) => {
      const statuses: number[] = []
      for (let count = 0; count < times; count++) {
        const { status } = await server.call(path, {
          method: "POST",
          body,
          ip,
          ...options,
        })
        statuses.push(status)
      }
      return statuses
    }
    const reset = await repeat(11, "/reset-password", {
      token: "guess",
      password: "a new password",
    })
    assert.deepEqual(reset, [...Array(10).fill(400), 429])
    const signUps = await repeat(21, "/sign-up", ada)
    assert.deepEqual(signUps, [...Array(20).fill(409), 429])
    const changes = await repeat(
      11,
      "/change-password",
      { currentPassword: "guess", newPassword: "a new password" },
      { headers }
    )
    assert.deepEqual(changes, [...Array(10).fill(400), 429])
  } finally {
    await server.close()
  }
})
