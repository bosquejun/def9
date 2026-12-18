import assert from "node:assert/strict"
import { test } from "node:test"

import { defineAdmin } from "@def9/admin-kit"

import { contract } from "./support/notes.ts"

const Widget = () => null

test("widgets go on the first page or either end of the top bar", () => {
  const admin = defineAdmin(contract, {
    widgets: [
      { slot: "home", component: Widget },
      { slot: "topbar.start", component: Widget },
      { slot: "topbar.end", component: Widget },
    ],
  })
  assert.deepEqual(
    admin.widgets.map(({ slot }) => slot),
    ["home", "topbar.start", "topbar.end"]
  )
})

test("a widget in a slot that doesn't exist is rejected", () => {
  assert.throws(
    () =>
      defineAdmin(contract, {
        widgets: [{ slot: "topbar.middle" as "topbar.end", component: Widget }],
      }),
    /slot/
  )
})
