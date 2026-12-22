import assert from "node:assert/strict"
import { test } from "node:test"

import { defineContract, defineModule, id } from "@def9/core"
import { defineModel, fk } from "@def9/core/server"
import { z } from "zod"

const shop = defineModule({
  id: "shop",
  contract: defineContract({ operations: {} }),
})
const items = defineModel(shop, {
  schema: z.object({ name: z.string(), count: z.int() }),
})
const line = {
  name: "lines",
  primaryKey: { column: "id" },
  schema: z.object({ id: id(), itemId: z.string(), count: z.int() }),
} as const

test("keys and indexes name the model's own columns", () => {
  const unknown = /has no column nope/
  assert.throws(
    // @ts-expect-error The model has no such column.
    () => defineModel(shop, { ...line, unique: ["nope"] }),
    unknown
  )
  assert.throws(
    // @ts-expect-error The model has no such column.
    () => defineModel(shop, { ...line, indexes: [["count", "nope"]] }),
    unknown
  )
  assert.throws(
    () =>
      // @ts-expect-error The model has no such column.
      defineModel(shop, {
        schema: z.object({ a: z.string() }),
        foreignKeys: { nope: fk(items) },
      }),
    unknown
  )
  assert.throws(
    () => defineModel(shop, { ...line, indexes: [["count", "count"]] }),
    /repeats a column/
  )
  // Generated columns can be indexed too.
  defineModel(shop, {
    schema: z.object({ a: z.string() }),
    indexes: [["a", "createdAt"]],
  })
})

test("foreign keys refer to a matching key in the same module", () => {
  const other = defineModule({ ...shop, id: "other" })
  assert.throws(
    () => defineModel(other, { ...line, foreignKeys: { itemId: fk(items) } }),
    /can only refer to the same module/
  )
  assert.throws(
    () => defineModel(shop, { ...line, foreignKeys: { count: fk(items) } }),
    /another type than shops\.id/
  )
  assert.throws(
    () =>
      defineModel(shop, {
        ...line,
        foreignKeys: { itemId: fk(items, { onDelete: "setNull" }) },
      }),
    /must be \.nullable\(\)/
  )
  // @ts-expect-error Only a model or "self" can be referred to.
  assert.throws(() => fk("items"), /Expected a model/)
})
