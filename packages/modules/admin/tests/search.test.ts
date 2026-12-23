import assert from "node:assert/strict"
import { test } from "node:test"

import { defineAdmin } from "@def9/admin-kit"

import { contract } from "./support/notes.ts"

const run = async () => ({ default: () => {} })

test("an action either opens one of the module's pages or runs", () => {
  assert.throws(
    () => defineAdmin(contract, { search: { actions: [{ label: "Sync" }] } }),
    /either to, the page it opens, or run/
  )
  assert.throws(
    () =>
      defineAdmin(contract, {
        search: { actions: [{ label: "Sync", to: "/", run }] },
      }),
    /either to, the page it opens, or run/
  )
  assert.throws(
    () =>
      defineAdmin(contract, {
        search: { actions: [{ label: "Sync", to: "/missing" }] },
      }),
    /isn't one of the/
  )
  defineAdmin(contract, { search: { actions: [{ label: "Sync", run }] } })
})

test("a record source needs an operation that takes a search term", () => {
  const source = { label: "Notes", row: () => ({ title: "" }) }
  for (const operation of ["missing", "ping"]) {
    assert.throws(() =>
      defineAdmin(contract, {
        search: { records: [{ ...source, operation }] },
      })
    )
  }
})
