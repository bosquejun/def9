import assert from "node:assert/strict"
import { test } from "node:test"

import { defineAdmin } from "@def9/admin-kit"

import { groupNavItems } from "../dist/app/navigation/groups.js"
import { contract } from "./support/notes.ts"

test("nav items without a group come first, then groups in order of appearance", () => {
  const groups = groupNavItems([
    { label: "Home" },
    { label: "Posts", group: "Content" },
    { label: "Feedback", group: "Product" },
    { label: "Pages", group: "Content" },
    { label: "Inbox" },
  ])
  assert.deepEqual(
    groups.map(({ label, items }) => [label, items.map((item) => item.label)]),
    [
      [undefined, ["Home", "Inbox"]],
      ["Content", ["Posts", "Pages"]],
      ["Product", ["Feedback"]],
    ]
  )
})

test("only groups with items are returned", () => {
  assert.deepEqual(groupNavItems([{ label: "Posts", group: "Content" }]), [
    { label: "Content", items: [{ label: "Posts", group: "Content" }] },
  ])
})

test("a module names a nav item's group, which can't be blank", () => {
  const Page = async () => ({ default: () => null })
  const admin = defineAdmin(contract, {
    nav: { label: "Notes", group: " Content " },
    pages: { "/": Page },
  })
  assert.equal(admin.nav[0].group, "Content")
  assert.throws(() =>
    defineAdmin(contract, {
      nav: { label: "Notes", group: " " },
      pages: { "/": Page },
    })
  )
})
