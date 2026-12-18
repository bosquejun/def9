import assert from "node:assert/strict"
import { test } from "node:test"

import {
  groupPermissions,
  humanize,
  permissionLabel,
} from "../dist/admin/roles/grouping.js"

test("the role screen groups permissions by module, then resource", () => {
  const groups = groupPermissions([
    { name: "feedback:items.create", description: "Create items" },
    { name: "auth:users.list", description: "List users", label: "List" },
    { name: "auth:apiKeys.manage", description: "Manage keys" },
    { name: "feedback:items.remove", description: "Remove items" },
    { name: "admin:access", description: "Open the admin" },
  ])
  assert.deepEqual(
    groups.map(({ module, sets }) => [
      module,
      sets.map(({ resource, permissions }) => [
        resource,
        permissions.map(({ name }) => name),
      ]),
    ]),
    [
      ["admin", [["", ["admin:access"]]]],
      [
        "auth",
        [
          ["users", ["auth:users.list"]],
          ["apiKeys", ["auth:apiKeys.manage"]],
        ],
      ],
      [
        "feedback",
        [["items", ["feedback:items.create", "feedback:items.remove"]]],
      ],
    ]
  )
})

test("the role screen names permissions for people", () => {
  assert.equal(humanize("apiKeys"), "API keys")
  assert.equal(humanize("audit-log"), "Audit log")
  assert.equal(
    permissionLabel({
      name: "auth:users.list",
      description: "",
      label: "List",
    }),
    "List"
  )
  assert.equal(
    permissionLabel({ name: "billing:invoices.markPaid", description: "" }),
    "Mark paid"
  )
  assert.equal(
    permissionLabel({ name: "admin:access", description: "" }),
    "Access"
  )
})
