import assert from "node:assert/strict"
import { test } from "node:test"

import { defineAdmin } from "@def9/admin-kit"
import { settingsPath } from "@def9/admin-kit/host"

import { contract } from "./support/notes.ts"

const Page = async () => ({ default: () => null })

test("a module adds settings pages with their own nav", () => {
  const admin = defineAdmin(contract, {
    settings: {
      nav: { label: "Notifications", to: "/notifications" },
      pages: { "/notifications": Page },
    },
  })
  assert.deepEqual(admin.settings.nav, [
    { label: "Notifications", to: "/notifications" },
  ])
  assert.deepEqual(Object.keys(admin.settings.pages), ["/notifications"])
  assert.equal(
    settingsPath("notes", "/notifications"),
    "/settings/notes/notifications"
  )
})

test("a module without settings has none", () => {
  const admin = defineAdmin(contract, {})
  assert.deepEqual(admin.settings, { pages: {}, nav: [] })
})

test("a settings nav item must open one of the settings pages", () => {
  assert.throws(
    () =>
      defineAdmin(contract, {
        pages: { "/": Page },
        settings: { nav: { label: "Notifications", to: "/" } },
      }),
    /Notifications opens \/, which isn't one of the module's settings pages/
  )
})
