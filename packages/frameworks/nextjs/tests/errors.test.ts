import assert from "node:assert/strict"
import { test } from "node:test"

import { Def9Error } from "@def9/core"

import { ownError } from "../dist/errors.js"

const failure = {
  code: "RATE_LIMITED",
  kind: "rate_limited",
  message: "Try again later",
  details: { limit: 3 },
  operation: "auth.signIn",
  retryAfterSeconds: 9,
} as const

test("an error from another copy of the core becomes this one's", () => {
  const cause = new Error("why")
  // What a second copy throws: the same fields, and a class of its own.
  const { message, ...fields } = failure
  const foreign = Object.assign(new Error(message, { cause }), fields, {
    name: "Def9Error",
  })
  const own = ownError(foreign)
  assert.ok(own instanceof Def9Error)
  assert.equal(own.cause, cause)
  assert.equal(own.stack, foreign.stack)
  for (const key of Object.keys(failure) as (keyof typeof failure)[]) {
    assert.deepEqual(own[key], failure[key])
  }
})

test("other errors stay as they are", () => {
  const known = new Def9Error(failure)
  assert.equal(ownError(known), known)
  const other = new TypeError("no")
  assert.equal(ownError(other), other)
  assert.equal(ownError("text"), "text")
})
