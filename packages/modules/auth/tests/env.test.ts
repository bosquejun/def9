import assert from "node:assert/strict"
import { test } from "node:test"

import auth, { bearer, session } from "@def9/auth"
import { defineConfig } from "@def9/core"
import { ZodError } from "zod"

const variables = [
  "DEF9_AUTH_ALLOW_SIGN_UP",
  "DEF9_AUTH_SESSION_TTL_DAYS",
  "DEF9_AUTH_PASSWORD_MIN_LENGTH",
  "DEF9_AUTH_API_KEY_TTL_DAYS",
]

test("auth settings default to their environment variables, and the config wins", (t) => {
  t.after(() => variables.forEach((name) => delete process.env[name]))
  const install = (options?: Parameters<typeof auth>[0]) =>
    auth({ strategies: [session(), bearer()], ...options })
  assert.deepEqual(settings(install()), {
    signUp: true,
    minLength: 10,
    sessionDays: 30,
    keyDays: 90,
  })
  process.env.DEF9_AUTH_ALLOW_SIGN_UP = "false"
  process.env.DEF9_AUTH_SESSION_TTL_DAYS = "7"
  process.env.DEF9_AUTH_PASSWORD_MIN_LENGTH = "12"
  process.env.DEF9_AUTH_API_KEY_TTL_DAYS = "30"
  assert.deepEqual(settings(install()), {
    signUp: false,
    minLength: 12,
    sessionDays: 7,
    keyDays: 30,
  })
  assert.deepEqual(
    settings(
      auth({
        signUp: true,
        passwords: { minLength: 8 },
        strategies: [session({ ttlDays: 1 }), bearer({ ttlDays: 2 })],
      })
    ),
    { signUp: true, minLength: 8, sessionDays: 1, keyDays: 2 }
  )
})

test("the config lists every invalid auth variable at once", (t) => {
  const names = [...variables, "DEF9_AUTH_PEPPER"]
  t.after(() => names.forEach((name) => delete process.env[name]))
  process.env.DEF9_AUTH_PASSWORD_MIN_LENGTH = "4"
  process.env.DEF9_AUTH_SESSION_TTL_DAYS = "forever"
  process.env.DEF9_AUTH_PEPPER = "too short to use"
  // auth() falls back to defaults; the config check reports the problems.
  const installed = auth()
  assert.equal(installed.options.passwords.minLength, 10)
  assert.throws(
    () => defineConfig({ modules: [installed] }),
    (error) => {
      assert.ok(error instanceof ZodError)
      assert.deepEqual(
        error.issues.map(({ path }) => path[1]),
        [
          "DEF9_AUTH_SESSION_TTL_DAYS",
          "DEF9_AUTH_PASSWORD_MIN_LENGTH",
          "DEF9_AUTH_PEPPER",
        ]
      )
      assert.ok(!error.message.includes("too short to use"))
      return true
    }
  )
})

function settings({ options }: ReturnType<typeof auth>) {
  const ttl = (kind: "session" | "bearer") => {
    const strategy = options.strategies.find(
      (strategy) => strategy.kind === kind
    )
    return strategy && "ttlDays" in strategy ? strategy.ttlDays : undefined
  }
  return {
    signUp: options.signUp,
    minLength: options.passwords.minLength,
    sessionDays: ttl("session"),
    keyDays: ttl("bearer"),
  }
}
