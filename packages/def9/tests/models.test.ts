import assert from "node:assert/strict"
import { test } from "node:test"

import {
  createId,
  defineContract,
  defineEntity,
  defineModule,
  id,
} from "@def9/core"
import {
  createModuleRunner,
  defineHandlers,
  defineModel,
} from "@def9/core/server"
import { z, ZodError } from "zod"

import { feedback } from "./support/feedback.ts"

test("generated NanoIDs reserve underscores for positions after the first", () => {
  for (let index = 0; index < 1024; index++) {
    assert.match(createId(), /^[A-Za-z0-9-][A-Za-z0-9_-]{20}$/)
    assert.match(createId("fbi"), /^fbi_[A-Za-z0-9-][A-Za-z0-9_-]{20}$/)
  }
  assert.equal(
    id("fbi").parse("fbi__SdxodoDJn6zmj1xOuirx"),
    "fbi__SdxodoDJn6zmj1xOuirx"
  )
  assert.equal(
    id("fbi").parse("fbi_a_bcdefghijklmnopqrst"),
    "fbi_a_bcdefghijklmnopqrst"
  )
})

test("models use contract table names, a standard id column, and prefixed NanoIDs", () => {
  const module = defineModule({
    ...feedback,
    contract: defineContract({
      ...feedback.contract,
      naming: {
        singular: "roadmap-item",
        plural: "roadmap-items",
      },
    }),
  })
  const schema = z.object({ title: z.string() })
  const model = defineModel(module, { schema, idPrefix: "fbi" })

  const key = model.createId()
  assert.equal(model.module, module)
  assert.equal(model.name, "roadmap-items")
  assert.equal(model.table, "roadmap_items")
  const runner = createModuleRunner(
    module,
    defineHandlers(module, { getTop: () => [] })
  )
  assert.equal(runner.collectionName, "roadmap-items")
  assert.equal(runner.singularName, "roadmap-item")
  const defaultModel = defineModel(feedback, { schema })
  assert.equal(defaultModel.table, "feedbacks")
  assert.equal(defaultModel.primaryKey.column, "id")
  const custom = defineModel(feedback, {
    name: "comments",
    schema: schema.extend({ comment_id: id("comment") }),
    primaryKey: { column: "comment_id", prefix: "comment" },
  })
  assert.equal(custom.table, "feedback__comments")
  assert.deepEqual(Object.keys(custom.schema.shape), ["title", "comment_id"])
  assert.deepEqual(model.primaryKey, {
    column: "id",
    prefix: "fbi",
  })
  const row = {
    id: key,
    title: "Example",
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-02T00:00:00.000Z",
  }
  assert.deepEqual(model.schema.parse(row), row)
  assert.equal(model.schema.safeParse({ ...row, id: undefined }).success, false)
  assert.equal(
    model.schema.safeParse({ ...row, createdAt: undefined }).success,
    false
  )
  assert.equal(
    model.schema.safeParse({ ...row, updatedAt: "yesterday" }).success,
    false
  )
  assert.match(key, /^fbi_[A-Za-z0-9_-]{21}$/)
  assert.equal(id("other").safeParse(key).success, false)
  assert.equal(id().safeParse(createId()).success, true)
  assert.throws(
    () =>
      defineModel(module, {
        name: "items",
        schema,
        primaryKey: { column: "missing" },
      }),
    /Model schema is missing primary key column/
  )
  for (const name of ["id", "createdAt", "updatedAt"]) {
    assert.throws(
      () =>
        defineModel(module, { schema: schema.extend({ [name]: z.string() }) }),
      {
        message: `Model for feedback already declares generated column ${name}`,
      }
    )
  }
})

test("derives the storage model from the complete public entity", () => {
  const entity = defineEntity({
    schema: { title: z.string(), votes: z.int() },
    idPrefix: "fbi",
  })
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ entity, operations: {} }),
  })
  const model = defineModel(module, { columns: { privateNote: z.string() } })
  const id = model.createId()
  assert.match(id, /^fbi_/)
  assert.equal(model.primaryKey.column, "id")
  assert.equal(model.schema.shape.id, entity.shape.id)

  const record = {
    title: "Dark mode",
    votes: 2,
    createdAt: "2026-01-01T00:00:00.000Z",
    updatedAt: "2026-01-01T00:00:00.000Z",
  }
  assert.deepEqual(entity.parse({ ...record, id, privateNote: "internal" }), {
    ...record,
    id,
  })
  assert.deepEqual(
    model.schema.parse({ ...record, id, privateNote: "internal" }),
    { ...record, id, privateNote: "internal" }
  )
  assert.throws(() =>
    defineModel(module, { columns: { updatedAt: z.string() } })
  )
  assert.throws(() => defineModel(module, { columns: { id: z.string() } }))
  assert.throws(
    // @ts-expect-error There is no contract entity from which to derive a model.
    () => defineModel(feedback),
    /requires an entity or an explicit schema/
  )
})

test("validates entity definitions and supports unprefixed IDs", () => {
  for (const name of ["id", "createdAt", "updatedAt"]) {
    assert.throws(
      () => defineEntity({ schema: { [name]: z.string() } }),
      ZodError
    )
  }
  // @ts-expect-error Entity fields must be Zod schemas.
  assert.throws(() => defineEntity({ schema: { title: "string" } }), ZodError)
  assert.throws(() => defineEntity({ schema: {}, idPrefix: "fbi_" }), ZodError)
  const entity = defineEntity({ schema: {} })
  assert.throws(
    () => defineContract({ entity: z.object({}), operations: {} }),
    ZodError
  )
  const module = defineModule({
    id: "feedback",
    contract: defineContract({ entity, operations: {} }),
  })
  assert.equal(
    entity.shape.id.safeParse(defineModel(module).createId()).success,
    true
  )
})
