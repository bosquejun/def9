import assert from "node:assert/strict"
import { test } from "node:test"

import { defineAdmin } from "@def9/admin-kit"
import { defineContract, defineEntity, resource } from "@def9/core"
import { z } from "zod"

const Item = defineEntity({ schema: { title: z.string() } })
const contract = defineContract({
  entity: Item,
  operations: { items: resource(Item) },
})

const Page = async () => ({ default: () => null })
const account = { signIn: Page, menu: Page }

test("the module that signs people in adds pages that anyone can open", () => {
  const admin = defineAdmin(contract, {
    account: { ...account, pages: { "/return": Page } },
  })
  assert.deepEqual(Object.keys(admin.account?.pages ?? {}), ["/return"])
  assert.deepEqual(defineAdmin(contract, { account }).account?.pages, {})
})

test("a page is either for anyone or for people who may use the admin", () => {
  const define = (admin: Omit<Parameters<typeof defineAdmin>[1], "account">) =>
    defineAdmin(contract, {
      ...admin,
      account: { ...account, pages: { "/items": Page } },
    })
  const both = /\/items can't be in both pages and account.pages/
  assert.throws(() => define({ pages: { "/items": Page } }), both)
  // A resource adds its pages by itself.
  const items = { name: "items", label: "Items", to: "/items" }
  assert.throws(() => define({ resources: [items] }), both)
})
