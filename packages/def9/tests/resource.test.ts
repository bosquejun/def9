import assert from "node:assert/strict"
import { test } from "node:test"

import {
  crud,
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  definePermissions,
  query,
  resource,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineResourcePolicy,
  defineServerModule,
} from "@def9/core/server"
import { z } from "zod"

const Item = defineEntity({
  schema: {
    title: z.string().describe("Short title."),
    status: z.enum(["open", "done"]).default("open"),
    votes: z.number().int().default(0),
    ownerId: z.string(),
  },
  idPrefix: "itm",
})

test("resource() derives its operations, inputs, and outputs from the entity", () => {
  const { operations } = resource(Item, {
    readOnly: ["votes"],
    ownedBy: "ownerId",
  })
  assert.deepEqual(Object.keys(operations), [
    "list",
    "get",
    "getMany",
    "create",
    "update",
    "remove",
  ])
  const created: { title: string; status: "open" | "done" } =
    operations.create.input.parse({ title: "Dark mode" })
  assert.deepEqual(created, { title: "Dark mode", status: "open" })
  // Read-only, owner, and generated fields are rejected, not ignored.
  for (const field of ["votes", "ownerId", "id", "createdAt", "unknown"]) {
    const input = { title: "Dark mode", [field]: "x" }
    assert.equal(operations.create.input.safeParse(input).success, false)
  }
  // An update never fills in a default for a field the caller left out.
  const changes = operations.update.input.parse({ id: "itm_1", title: "New" })
  assert.deepEqual(changes, { id: "itm_1", title: "New" })
  // @ts-expect-error Read-only fields are absent from the update input.
  assert.equal(operations.update.input.shape.votes, undefined)
  assert.equal(
    operations.update.input.shape.title.unwrap().description,
    "Short title."
  )
  assert.deepEqual(operations.getMany.input.parse({ ids: "a,b" }), {
    ids: ["a", "b"],
  })
  const tooMany = { ids: Array.from({ length: 101 }, String) }
  assert.equal(operations.getMany.input.safeParse(tooMany).success, false)
  assert.equal(operations.getMany.input.safeParse({ ids: [] }).success, false)

  const readable = resource(Item, { operations: ["list", "get"] }).operations
  assert.deepEqual(Object.keys(readable), ["list", "get"])
  // @ts-expect-error The resource does not generate this operation.
  assert.equal(readable.create, undefined)
})

test("resource() rejects options that could not work", () => {
  // @ts-expect-error The entity has no such field.
  assert.throws(() => resource(Item, { readOnly: ["missing"] }), /missing/)
  assert.throws(
    () => resource(Item, { readOnly: ["title"] }),
    /Read-only field title needs a default/
  )
  assert.doesNotThrow(() =>
    resource(Item, { readOnly: ["title"], operations: ["list", "update"] })
  )
  assert.throws(
    () => resource(Item, { auth: "public", ownedBy: "ownerId" }),
    /public resource has no caller/
  )
  assert.throws(() => resource(Item, { ownedBy: "id" }), /Def9 sets id/)
  assert.throws(
    () => resource(Item, { operations: ["list", "list"] }),
    /must be unique/
  )
  assert.throws(
    // @ts-expect-error The entity must come from defineEntity().
    () => resource(z.string()),
    z.ZodError
  )
})

const permissions = definePermissions({
  manage: { description: "Manage items" },
  items: crud("items"),
  readers: { list: { description: "List items" } },
})

test("a resource takes one permission, or one per operation from a group", () => {
  const { operations } = defineContract({
    permissions,
    operations: {
      items: resource(Item, { auth: permissions.items }),
      archivedItems: resource(Item, {
        auth: permissions.manage,
        operations: ["list", "remove"],
      }),
      root: resource(Item, { path: "/", operations: ["list", "get"] }),
    },
  })
  const summary = (entry: { operations: object }) =>
    Object.entries(entry.operations).map(([name, { path, auth }]) => [
      name,
      path,
      auth.name ?? auth,
    ])
  assert.deepEqual(summary(operations.items), [
    ["list", "/items", "items.list"],
    ["get", "/items/{id}", "items.get"],
    ["getMany", "/items/get-many", "items.get"],
    ["create", "/items", "items.create"],
    ["update", "/items/{id}", "items.update"],
    ["remove", "/items/{id}", "items.remove"],
  ])
  assert.deepEqual(summary(operations.archivedItems), [
    ["list", "/archived-items", "manage"],
    ["remove", "/archived-items/{id}", "manage"],
  ])
  assert.deepEqual(summary(operations.root), [
    ["list", "/", "authenticated"],
    ["get", "/{id}", "authenticated"],
  ])

  const create: "items.create" = operations.items.operations.create.auth.name
  assert.equal(create, "items.create")
  const { nope } = definePermissions({ nope: { description: "Undeclared" } })
  const missing = resource(Item, { auth: nope })
  assert.throws(
    // @ts-expect-error The contract does not declare this permission.
    () => defineContract({ permissions, operations: { missing } }),
    /Unknown module permission/
  )
  assert.throws(
    // @ts-expect-error The group has no permission for get and the rest.
    () => resource(Item, { auth: permissions.readers }),
    /get operation needs a "get" permission/
  )
  assert.doesNotThrow(() =>
    resource(Item, { auth: permissions.readers, operations: ["list"] })
  )
  assert.throws(
    () =>
      query({
        // @ts-expect-error Only a resource can require a whole group.
        auth: permissions.items,
        input: z.object({}),
        output: Item,
      }),
    z.ZodError
  )
})

const shelf = defineModule({
  id: "shelf",
  contract: defineContract({
    entity: Item,
    operations: { items: resource(Item) },
  }),
})
const other = defineModule({ ...shelf, id: "other" })
const model = defineModel(shelf)

test("defineHandlers() checks a resource's model and policy", () => {
  assert.doesNotThrow(() => defineHandlers(shelf, { items: { model } }))
  assert.throws(
    // @ts-expect-error A resource takes a model, not a handler function.
    () => defineHandlers(shelf, { items: () => [] }),
    /Expected \{ model, policy\?, afterRemove\? \}/
  )
  const foreign = defineModel(other)
  assert.throws(
    // @ts-expect-error The model belongs to another module.
    () => defineHandlers(shelf, { items: { model: foreign } }),
    /belongs to another module/
  )
  const partial = defineModel(shelf, {
    schema: z.object({ title: z.string() }),
  })
  assert.throws(
    // @ts-expect-error The model lacks columns the entity declares.
    () => defineHandlers(shelf, { items: { model: partial } }),
    /has no status column/
  )
  assert.throws(
    // @ts-expect-error The module has no resource with this name.
    () => defineResourcePolicy(shelf, "missing", {}),
    /has no resource named missing/
  )
  const policy = defineResourcePolicy(other, "items", {})
  assert.throws(
    // @ts-expect-error The policy belongs to another module.
    () => defineHandlers(shelf, { items: { model, policy } }),
    /belongs to another resource/
  )
})

test("defineHandlers() refuses an afterRemove that could never run", () => {
  assert.doesNotThrow(() =>
    defineHandlers(shelf, {
      items: { model, afterRemove: ({ row }) => void row.title },
    })
  )
  assert.throws(
    // @ts-expect-error It has to be a function.
    () => defineHandlers(shelf, { items: { model, afterRemove: true } }),
    /Expected a function/
  )
  const kept = defineModule({
    id: "kept",
    contract: defineContract({
      entity: Item,
      operations: { items: resource(Item, { operations: ["list", "get"] }) },
    }),
  })
  assert.throws(
    () =>
      defineHandlers(kept, {
        items: { model: defineModel(kept), afterRemove() {} },
      }),
    /has afterRemove but no remove operation/
  )
})

test("defineHandlers() refuses a model with a column that create can't fill", () => {
  const nothingSets = (column: string, label = "shelf.items") => ({
    message: `Nothing sets the ${column} column of the model for ${label}, so every create would fail. Add a default, such as .nullable().default(null), or leave create out of the resource's operations.`,
  })
  const register = (hostNotes: z.ZodType) =>
    defineHandlers(shelf, {
      items: { model: defineModel(shelf, { columns: { hostNotes } }) },
    })
  for (const column of [
    z.string(),
    z.string().nullable(),
    z.unknown(),
    z.string().refine(async () => true),
  ]) {
    assert.throws(() => register(column), nothingSets("hostNotes"))
  }
  for (const column of [
    z.string().nullable().default(null),
    z.string().default("none"),
    // Only a write can run an async check, so it isn't refused here.
    z
      .string()
      .default("none")
      .refine(async () => true),
  ]) {
    assert.doesNotThrow(() => register(column))
  }

  // The entity's own default doesn't reach a model that declares its schema.
  const locked = defineModule({
    id: "locked",
    contract: defineContract({
      operations: {
        items: resource(Item, { readOnly: ["votes"], ownedBy: "ownerId" }),
      },
    }),
  })
  const { title, status, votes, ownerId } = Item.shape
  const schema = z.object({ title, status, votes, ownerId })
  const model = defineModel(locked, { schema })
  assert.doesNotThrow(() => defineHandlers(locked, { items: { model } }))
  const undefaulted = defineModel(locked, {
    schema: schema.extend({ votes: z.number() }),
  })
  assert.throws(
    // @ts-expect-error The model has no default for a field the entity gives one.
    () => defineHandlers(locked, { items: { model: undefaulted } }),
    nothingSets("votes", "locked.items")
  )
})

test("a resource without create needs no default for a server-only column", () => {
  const readable = defineModule({
    id: "readable",
    contract: defineContract({
      entity: Item,
      operations: { items: resource(Item, { operations: ["list", "update"] }) },
    }),
  })
  const hidden = { columns: { hostNotes: z.string().nullable() } }
  assert.doesNotThrow(() =>
    defineHandlers(readable, {
      items: { model: defineModel(readable, hidden) },
    })
  )
})

test("defineHandlers() refuses a tenant model unless its resource requires a tenant", () => {
  const register = (tenant?: "required" | "optional") => {
    const scoped = defineModule({
      id: "scoped",
      contract: defineContract({
        tenant,
        entity: Item,
        operations: { items: resource(Item) },
      }),
    })
    const model = defineModel(scoped, { tenant: true })
    return defineHandlers(scoped, { items: { model } })
  }
  for (const tenant of [undefined, "optional"] as const) {
    assert.throws(() => register(tenant), {
      message:
        'The model for scoped.items belongs to a tenant, so every call needs one. Set tenant: "required" in the resource\'s defineContract(), or remove tenant: true from the model.',
    })
  }
  // Def9 fills tenantId, so it needs no default on a tenant model.
  assert.doesNotThrow(() => register("required"))
  // On any other model it is a column like the rest.
  const own = defineModel(shelf, { columns: { tenantId: z.string() } })
  assert.throws(
    () => defineHandlers(shelf, { items: { model: own } }),
    /Nothing sets the tenantId column/
  )
})

test("startup requires a resource's model and warns when any user can change any row", () => {
  const logs: string[] = []
  const config = defineConfig({
    logger: defineLogger({ write: ({ message }) => void logs.push(message) }),
    modules: [
      defineServerModule(shelf, {
        auth: { resolve: () => null, hasPermission: () => false },
      }),
    ],
  })
  assert.throws(
    () => createApp(config, defineHandlers(shelf, {})),
    /Missing handler for shelf.items.list/
  )
  createApp(config, defineHandlers(shelf, { items: { model } }))
  assert.equal(logs.length, 1)
  assert.match(logs[0], /every signed-in user can change every row/)
  const policy = defineResourcePolicy(shelf, "items", { scope: () => true })
  createApp(config, defineHandlers(shelf, { items: { model, policy } }))
  assert.equal(logs.length, 1)
})

test("a scope with a missing or empty filter fails instead of allowing every row", async () => {
  const scopes = [{}, { ownerId: undefined }]
  for (const scope of scopes) {
    const policy = defineResourcePolicy(shelf, "items", { scope: () => scope })
    const app = createApp(
      defineConfig({
        modules: [
          defineServerModule(shelf, {
            auth: { resolve: () => null, hasPermission: () => false },
          }),
        ],
      }),
      defineHandlers(shelf, { items: { model, policy } })
    )
    await assert.rejects(
      app.api(shelf).as({ id: "ann" }).items.list(),
      /has no fields|Invalid input/
    )
  }
})

test("a resource can say itself that it runs inside a tenant", () => {
  const define = (tenant?: "required" | "optional") =>
    defineModule({
      id: "scoped",
      contract: defineContract({
        entity: Item,
        operations: { items: resource(Item, { tenant }) },
      }),
    })
  for (const tenant of [undefined, "optional", "required"] as const) {
    const { operations } = define(tenant).contract.operations.items
    for (const operation of Object.values(operations)) {
      const scope = "tenant" in operation ? operation.tenant : undefined
      assert.equal(scope, tenant)
    }
  }
  const register = (tenant?: "required" | "optional") => {
    const scoped = define(tenant)
    return defineHandlers(scoped, {
      items: { model: defineModel(scoped, { tenant: true }) },
    })
  }
  assert.doesNotThrow(() => register("required"))
  assert.throws(() => register("optional"), /so every call needs one/)
})
