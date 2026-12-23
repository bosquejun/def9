import assert from "node:assert/strict"
import { test } from "node:test"

import {
  combineContracts,
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  resource,
} from "@def9/core"
import type { DatabaseProvider } from "@def9/core/adapters"
import {
  createApp,
  defineHandlers,
  defineModel,
  defineResourcePolicy,
  defineServerModule,
} from "@def9/core/server"
import { z } from "zod"

const Link = defineEntity({
  schema: { url: z.string(), title: z.string() },
  idPrefix: "lnk",
})
const SignedLink = defineEntity({
  schema: { url: z.string(), title: z.string(), ownerId: z.string() },
  idPrefix: "lnk",
})

/** The same rows twice: `own` hides the owner and `signed` shows it. */
const contract = defineContract({
  entity: Link,
  operations: {
    own: resource(Link, { ownedBy: "ownerId" }),
    signed: resource(SignedLink, { ownedBy: "ownerId" }),
  },
})
const links = defineModule({ id: "links", contract })
const model = defineModel(links, {
  columns: { ownerId: z.string() },
})

test("ownedBy takes an entity field or a column that only the model has", () => {
  const { own, signed } = contract.operations
  assert.equal(own.ownedBy, "ownerId")
  assert.equal(signed.ownedBy, "ownerId")
  assert.equal("ownerId" in own.operations.get.output.shape, false)
  assert.equal("ownerId" in signed.operations.get.output.shape, true)
  // @ts-expect-error Responses leave the private column out.
  assert.equal(own.operations.get.output.shape.ownerId, undefined)
  // Callers can set neither kind.
  for (const { operations } of [own, signed]) {
    const { create, update } = operations
    assert.equal("ownerId" in create.input.shape, false)
    const forged = { url: "/", title: "Forged", ownerId: "ben" }
    assert.equal(create.input.safeParse(forged).success, false)
    assert.equal(
      update.input.safeParse({ id: "lnk_1", ownerId: "ben" }).success,
      false
    )
  }

  // What can't be an owner is still refused in the contract.
  assert.throws(() => resource(Link, { ownedBy: "id" }), /Def9 sets id/)
  assert.throws(
    () => resource(Link, { ownedBy: "ownerId", auth: "public" }),
    /public resource has no caller to store in ownerId/
  )
  assert.throws(
    // @ts-expect-error Read-only fields are always the entity's.
    () => resource(Link, { ownedBy: "ownerId", readOnly: ["ownerId"] }),
    /Expected ownerId to be a field/
  )
})

/** Links whose owner is private, for a model that may not fit. */
function linksOwnedBy<const Owner extends string>(ownedBy: Owner) {
  return defineModule({
    id: "links",
    contract: defineContract({
      tenant: "required",
      entity: Link,
      operations: { items: resource(Link, { ownedBy }) },
    }),
  })
}

test("defineHandlers() refuses a model that has nowhere to store the owner", () => {
  const owned = linksOwnedBy("ownerId")
  assert.throws(
    // @ts-expect-error The model has no ownerId column.
    () => defineHandlers(owned, { items: { model: defineModel(owned) } }),
    {
      message:
        "The model for links.items has no ownerId column, so ownedBy has nowhere to store the owner. Add the column to the model, such as columns: { ownerId: z.string() } in defineModel(), or set ownedBy to a column it has.",
    }
  )
  const numbered = defineModel(owned, { columns: { ownerId: z.number() } })
  // @ts-expect-error A user's ID is text, so a number can't hold it.
  void (() => defineHandlers(owned, { items: { model: numbered } }))

  // Create fills the column, so it needs no default. One is still allowed.
  for (const ownerId of [
    z.string(),
    z.string().nullable(),
    z.string().nullable().default(null),
  ]) {
    const model = defineModel(owned, { columns: { ownerId } })
    assert.doesNotThrow(() => defineHandlers(owned, { items: { model } }))
  }

  // Def9 would replace the owner with the tenant.
  const byTenant = linksOwnedBy("tenantId")
  const tenantModel = defineModel(byTenant, { tenant: true })
  assert.throws(
    // @ts-expect-error The model's type doesn't show the tenant's column.
    () => defineHandlers(byTenant, { items: { model: tenantModel } }),
    {
      message:
        "Def9 sets tenantId on the model for links.items, so ownedBy cannot name it. Store the owner in another column, such as ownerId.",
    }
  )
  const own = defineModel(byTenant, { columns: { tenantId: z.string() } })
  assert.doesNotThrow(() => defineHandlers(byTenant, { items: { model: own } }))
})

test("a combined contract keeps a private owner", () => {
  const combined = defineModule({
    id: "links",
    contract: combineContracts({
      entity: Link,
      contracts: { saved: contract },
    }),
  })
  assert.throws(
    // @ts-expect-error The model has no ownerId column.
    () => defineHandlers(combined, { own: { model: defineModel(combined) } }),
    /The model for links\.own has no ownerId column/
  )
  const model = defineModel(combined, { columns: { ownerId: z.string() } })
  defineHandlers(combined, { own: { model }, signed: { model } })
})

const row = {
  id: model.createId(),
  url: "/",
  title: "Home",
  ownerId: "ann",
  createdAt: "2026-01-01T00:00:00.000Z",
  updatedAt: "2026-01-01T00:00:00.000Z",
}

/** Runs the links on a database that finds `row` for every read, and records the calls. */
async function startLinks(ruled: unknown[]) {
  const reads: { select: readonly string[]; where?: unknown }[] = []
  const inserted: Record<string, unknown>[] = []
  const rules = {
    scope: ({ authUser }: { authUser: { id: string } }) => ({
      ownerId: [authUser.id, "shared"],
    }),
  }
  const database: DatabaseProvider = {
    open: () => ({
      close() {},
      findMany(_table, { select, where }) {
        reads.push({ select, where })
        return [
          Object.fromEntries(
            Object.entries(row).filter(([name]) => select.includes(name))
          ),
        ]
      },
      insert(_table, values) {
        inserted.push(values)
      },
      update: () => 1,
      delete: () => 1,
    }),
  }
  const app = createApp(
    defineConfig({
      modules: [
        defineServerModule(links, {
          auth: { resolve: () => null, hasPermission: () => false },
        }),
      ],
      database,
    }),
    defineHandlers(links, {
      own: {
        model,
        policy: defineResourcePolicy(links, "own", {
          ...rules,
          can: {
            update({ row, authUser }) {
              const owner: string | null = row.ownerId
              ruled.push(row)
              return owner === authUser.id
            },
          },
        }),
      },
      signed: {
        model,
        policy: defineResourcePolicy(links, "signed", {
          ...rules,
          can: {
            update({ row, authUser }) {
              const owner: string = row.ownerId
              ruled.push(row)
              return owner === authUser.id
            },
          },
        }),
      },
    })
  )
  await app.start()
  return { app, reads, inserted }
}

test("a policy sees a private owner, and responses don't", async () => {
  const ruled: unknown[] = []
  const { app, reads, inserted } = await startLinks(ruled)
  try {
    const { ownerId: _, ...unsigned } = row
    for (const [name, shown] of [
      ["own", unsigned],
      ["signed", row],
    ] as const) {
      const calls = app.api(links).as({ id: "ann" })[name]
      const { id } = row
      assert.deepEqual((await calls.get({ id })).data, shown)
      assert.deepEqual((await calls.list()).data, [shown])
      assert.deepEqual((await calls.getMany({ ids: [id] })).data, [shown])
      for (const { select, where } of reads) {
        assert.equal(select.includes("ownerId"), name === "signed")
        assert.match(JSON.stringify(where), /\["ownerId",\["ann","shared"\]\]/)
      }

      // The rule needs the owner, whatever the caller may see.
      const changed = await calls.update({ id, title: "Home" })
      assert.deepEqual(changed.data, shown)
      assert.deepEqual(ruled.splice(0), [row])
      const shared = app.api(links).as({ id: "ben" })[name]
      await assert.rejects(shared.update({ id, title: "Taken" }), {
        code: "FORBIDDEN",
      })
      assert.deepEqual(ruled.splice(0), [row])

      const created = await calls.create({ url: "/new", title: "New" })
      assert.equal(inserted.splice(0)[0].ownerId, "ann")
      assert.equal("ownerId" in created.data, name === "signed")
      reads.length = 0
    }
  } finally {
    await app.close()
  }
})

test("a policy's types know a private owner and nothing else private", () => {
  defineResourcePolicy(links, "own", {
    // @ts-expect-error The contract doesn't name this column.
    scope: ({ authUser }) => ({ teamId: authUser.id }),
  })
  // @ts-expect-error An owner is matched by its ID.
  defineResourcePolicy(links, "own", { scope: () => ({ ownerId: 1 }) })
  const unowned = defineModule({
    id: "links",
    contract: defineContract({
      entity: Link,
      operations: { items: resource(Link) },
    }),
  })
  defineResourcePolicy(unowned, "items", {
    can: {
      // @ts-expect-error Without ownedBy, the row has the entity's fields only.
      update: ({ row, authUser }) => row.ownerId === authUser.id,
    },
  })
})
