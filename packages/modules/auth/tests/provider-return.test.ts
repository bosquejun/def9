import assert from "node:assert/strict"
import { test } from "node:test"

import { readAnswer } from "../dist/admin/providers/answer.js"

test("the return page finishes with what the provider added", () => {
  assert.deepEqual(readAnswer("?code=4%2F0Ab&state=a.b&scope=email"), {
    state: "a.b",
    code: "4/0Ab",
  })
})

test("the return page says why there is nothing to finish", () => {
  const titleOf = (search: string) => readAnswer(search).problem?.title
  assert.equal(titleOf("?error=access_denied&state=a.b"), "You canceled")
  assert.equal(titleOf(""), "There’s nothing to finish")
  assert.equal(titleOf("?code=only"), "There’s nothing to finish")
  // An error wins, whatever else is there.
  assert.equal(
    titleOf("?error=server_error&code=a&state=b"),
    "That didn’t work"
  )
})

test("the return page shows no text that someone else wrote", () => {
  const textOf = (search: string) => readAnswer(search).problem?.text ?? ""
  assert.match(textOf("?error=server_error"), /\(server_error\)/)
  for (const lure of [
    "?error=Call+555-0100+to+unlock+your+account",
    "?error=server_error&error_description=Call+555-0100",
  ]) {
    assert.doesNotMatch(textOf(lure), /555/)
  }
})
