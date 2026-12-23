import assert from "node:assert/strict"
import { test } from "node:test"

import { foldText, searchTextOf } from "../dist/data/search.js"

test("folds case, accents and letters that don't decompose", () => {
  assert.equal(foldText("  ÉLODIE   Łęski "), "elodie leski")
  assert.equal(foldText("Straße"), "strasse")
})

test("keeps one field from running into the next", () => {
  const text = searchTextOf(["name", "email"], {
    name: "Ann",
    email: "bo@x.test",
  })
  assert.equal(text, "ann\nbo@x.test")
  assert.ok(!text.includes(foldText("ann bo")))
  assert.equal(searchTextOf(["name"], { name: null }), "")
})
