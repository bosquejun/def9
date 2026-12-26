import assert from "node:assert/strict"
import { test } from "node:test"
import { defineAdmin } from "@def9/admin-kit"
import { contract, permissions } from "@def9/auth/contract"
import {
  defineContract,
  defineEntity,
  definePermissions,
  query,
  resource,
  crud,
} from "@def9/core"
import { z } from "zod"
import { visibleTo, pageRule } from "../dist/app/navigation/navigation.js"
import {
  fieldsFor,
  resourceInput,
  writable,
} from "../../../admin-kit/dist/resource-fields.js"
import { permitted } from "../../../admin-kit/dist/resource.js"
import { createAccess } from "../dist/app/access/access.js"

const Page = async () => ({ default: () => null })

test("staff-only nested links, tenant widgets and global permissions use the right grants", () => {
  const rule = permissions.roles.manage
  const module = defineAdmin(contract, {
    settings: {
      nav: { to: "/roles", label: "Roles", requires: rule, staffOnly: true },
      pages: { "/roles": Page, "/roles/$id": Page },
    },
    widgets: [
      { slot: "home", inTenant: true, requires: rule, component: () => null },
    ],
  })
  const grants = { global: ["admin:access"], current: ["auth:roles.manage"] }
  const nested = pageRule(module.settings.nav, "/roles/$id")
  assert.equal(visibleTo("auth", module, nested, true, "a", grants), false)
  assert.equal(
    visibleTo("auth", module, module.widgets[0], true, "a", grants),
    true
  )
  assert.equal(
    visibleTo("auth", module, module.widgets[0], true, null, grants),
    false
  )
  grants.global.push("auth:roles.manage")
  assert.equal(visibleTo("auth", module, nested, true, null, grants), true)
  assert.equal(visibleTo("auth", module, nested, false, null, grants), false)
  // A page about the platform leaves the sidebar while a tenant is open,
  // unless the module says it belongs there too.
  assert.equal(visibleTo("auth", module, nested, true, "a", grants), false)
  const kept = { ...nested, inTenant: "optional" as const }
  assert.equal(visibleTo("auth", module, kept, true, "a", grants), true)
  assert.throws(
    () =>
      defineAdmin(contract, {
        widgets: [
          {
            slot: "home",
            component: () => null,
            requires: { ...rule, name: "unknown" },
          },
        ],
      }),
    /Undeclared/
  )
})

test("resource pages opt in, inherit list permissions and preserve custom screens", async () => {
  const entity = defineEntity({
    schema: { title: z.string(), count: z.number(), visible: z.boolean() },
  })
  const permissions = definePermissions({ notes: crud("notes") })
  const contract = defineContract({
    permissions,
    operations: { notes: resource(entity, { auth: permissions.notes }) },
  })
  const config = { to: "/notes", name: "notes", label: "Notes" }
  const module = defineAdmin(contract, { resources: [config] })
  assert.equal(module.nav[0].requires?.name, "notes.list")
  for (const route of ["/notes", "/notes/new", "/notes/$id"])
    assert.equal(typeof (await module.pages[route]()).default, "function")
  assert.equal(
    defineAdmin(contract, {
      resources: [config],
      pages: { "/notes/$id": Page },
    }).pages["/notes/$id"],
    Page
  )
  assert.throws(
    () =>
      defineAdmin(contract, {
        resources: [config, { ...config, to: "/notes/new" }],
      }),
    /Duplicate/
  )
  assert.deepEqual(defineAdmin(contract, {}).pages, {})
  assert.equal(
    defineAdmin(contract, { resources: [config], pages: { "/notes": Page } })
      .pages["/notes"],
    Page
  )
  assert.throws(
    () => defineAdmin(contract, { resources: [{ ...config, name: "absent" }] }),
    /Expected a resource/
  )
})

test("a change of account or permissions evicts protected cache entries", async () => {
  let userId = "one"
  let permissions = ["admin:access", "auth:users.list"]
  const app = {
    queryOptions: () => ({
      queryFn: async () => ({ userId, permissions }),
      retry: () => false,
    }),
  }
  const access = createAccess({ app, tenants: false, tenant: undefined })
  const client = access.queryClient
  await client.fetchQuery(access.options)
  const key = ["auth", "users", "list"]
  client.setQueryData(key, ["private"])
  permissions = ["admin:access"]
  await client.fetchQuery(access.options)
  assert.equal(client.getQueryData(key), undefined)
  client.setQueryData(key, ["private"])
  userId = "two"
  await client.fetchQuery(access.options)
  assert.equal(client.getQueryData(key), undefined)
  client.clear()
})

test("generated writes respect defaults, nullable fields, read-only fields and validation", () => {
  const entity = defineEntity({
    schema: {
      title: z.string().trim().min(1),
      count: z.number().int().default(2),
      visible: z.boolean().default(true),
      pinned: z.boolean().nullable(),
      owner: z.string(),
      rank: z.number().default(1),
    },
  })
  const { create, update } = resource(entity, {
    ownedBy: "owner",
    readOnly: ["rank"],
  }).operations
  assert.equal(writable(create.input), true)
  assert.equal(writable(z.object({ nested: z.array(z.string()) })), false)
  const form = new FormData()
  for (const name of ["count", "visible", "pinned", "title"]) form.set(name, "")
  form.set("owner", "other")
  form.set("rank", "9")
  assert.equal(
    create.input.safeParse(resourceInput(create.input, form)).success,
    false
  )
  form.set("title", "Note")
  const data = create.input.parse(resourceInput(create.input, form))
  assert.deepEqual(data, {
    title: "Note",
    count: 2,
    visible: true,
    pinned: null,
  })
  const row = { id: "1", ...data }
  form.set("count", "2")
  form.set("visible", "false")
  assert.deepEqual(resourceInput(update.input, form, row), {
    id: "1",
    visible: false,
  })
  form.set("count", "2.5")
  assert.equal(
    update.input.safeParse(resourceInput(update.input, form, row)).success,
    false
  )
})

test("generated forms never ask for an owner, private or not", () => {
  const schema = { title: z.string() }
  for (const [entity, shown] of [
    [defineEntity({ schema }), false],
    [defineEntity({ schema: { ...schema, ownerId: z.string() } }), true],
  ] as const) {
    const items = resource(entity, { ownedBy: "ownerId" })
    const { create, update } = items.operations
    // The record's page lists the entity's fields.
    assert.equal("ownerId" in items.entity.shape, shown)
    const form = new FormData()
    form.set("title", "Note")
    form.set("ownerId", "someone")
    for (const { input } of [create, update]) {
      assert.equal(writable(input), true)
      assert.deepEqual(
        fieldsFor(input).map(({ name }) => name),
        ["title"]
      )
    }
    assert.deepEqual(resourceInput(create.input, form), { title: "Note" })
  }
})

test("optional tenant resources choose the active scope and skip disabled actions", () => {
  const entity = defineEntity({ schema: { title: z.string() } })
  const permissions = definePermissions({ notes: crud("notes") })
  const contract = defineContract({
    tenant: "optional",
    permissions,
    operations: {
      notes: resource(entity, {
        auth: permissions.notes,
        operations: ["list", "get"],
      }),
    },
  })
  const module = defineAdmin(contract, {
    resources: [{ name: "notes", to: "/", label: "Notes" }],
  })
  assert.deepEqual(Object.keys(module.pages), ["/", "/$id"])
  const grants = {
    global: [],
    current: ["book:notes.list", "book:notes.create"],
  }
  assert.equal(
    visibleTo("book", module, module.nav[0], true, null, grants),
    false
  )
  assert.equal(
    visibleTo("book", module, module.nav[0], true, "a", grants),
    true
  )
  const notes = contract.operations.notes
  assert.equal(permitted(notes, "list", "book", grants, "a"), true)
  assert.equal(permitted(notes, "get", "book", grants, "a"), false)
  assert.equal(permitted(notes, "create", "book", grants, "a"), false)
})

test("implicit tenant pages work in a solo app and wait for selection in a multi-tenant app", () => {
  const module = defineAdmin(
    defineContract({
      tenant: "required",
      operations: {
        list: query({
          path: "/",
          label: "List",
          input: z.object({}),
          output: z.array(z.object({ title: z.string() })),
        }),
      },
    }),
    { pages: { "/": Page } }
  )
  const grants = { global: [], current: [] }
  assert.equal(visibleTo("board", module, {}, true, null, grants, false), true)
  assert.equal(visibleTo("board", module, {}, true, null, grants, true), false)
  assert.equal(visibleTo("board", module, {}, true, "a", grants, true), true)
  assert.equal(
    visibleTo("board", module, { inTenant: true }, true, null, grants, false),
    false
  )
})
