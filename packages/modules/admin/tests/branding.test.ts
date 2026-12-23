import assert from "node:assert/strict"
import { test } from "node:test"
import admin from "@def9/admin"
import { defineAdmin } from "@def9/admin-kit"
import { contract } from "./support/notes.ts"

test("branding accepts local assets and rejects external URLs and invalid color values", () => {
  const branding = {
    logo: "/images/brand.svg",
    logoDark: "/images/dark.svg",
    favicon: "/mark.svg",
  }
  assert.doesNotThrow(() => admin({ branding }))
  for (const logo of ["//example.org/x", "../logo.svg", '/x"onclick='])
    assert.throws(() => admin({ branding: { logo } }))
  assert.throws(() =>
    admin({ branding: { colors: { primary: "red", foreground: "white" } } })
  )
})

test("a custom shell and both sidebar placements survive definition validation", () => {
  const shell = () => null
  const definition = defineAdmin(contract, {
    shell,
    widgets: [
      { slot: "sidebar.header", component: shell },
      { slot: "sidebar.footer", component: shell },
    ],
  })
  assert.equal(definition.shell, shell)
  assert.deepEqual(
    definition.widgets.map((w) => w.slot),
    ["sidebar.header", "sidebar.footer"]
  )
})
