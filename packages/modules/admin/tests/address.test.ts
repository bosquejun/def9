import assert from "node:assert/strict"
import { test } from "node:test"

import { parseSearch, stringifySearch } from "../dist/app/navigation/address.js"

test("opening a page doesn't change what its address says", () => {
  for (const search of [
    // Sign-in codes that look like a number.
    "?code=12345678912345678912&state=abc.def",
    "?code=12e45678901234567890",
    "?code=00123",
    "?code=4%2F0AXyz-9",
    // What pages keep there, and how the admin wrote it before.
    "?status=open&search=42",
    "?search=true",
    "?search=%2242%22",
  ]) {
    assert.equal(stringifySearch(parseSearch(search)), search)
  }
})

test("text that looks like a number comes back as the same text", () => {
  for (const text of ["42", "12345678912345678912", "1e5", "-0", "true"]) {
    const address = stringifySearch({ search: text })
    assert.deepEqual({ ...parseSearch(address) }, { search: text })
  }
})
