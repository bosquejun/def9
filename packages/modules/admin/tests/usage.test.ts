import assert from "node:assert/strict"
import { test } from "node:test"

import { contract } from "@def9/admin/contract"
import { screenOwners } from "@def9/telemetry"

import { ownerOf } from "../dist/app/usage/count-screens.js"

test("names Def9's own modules by their address, and no others", () => {
  for (const [path, owner] of [
    ["/", "home"],
    ["/settings", "home"],
    ["/auth/users/usr_123", "auth"],
    ["/settings/auth/sign-in-methods", "auth"],
    ["/settings/admin/appearance", "admin"],
    ["/plan-limits", "plan-limits"],
    ["/payroll/salaries", "custom"],
    ["/home", "custom"],
  ])
    assert.equal(ownerOf(path), owner, path)
})

test("the contract takes exactly the owners a report can have", () => {
  const { input } = contract.operations.countScreen
  assert.deepEqual(input.shape.screen.options, [...screenOwners])
  assert.equal(input.safeParse({ screen: "payroll" }).success, false)
})
