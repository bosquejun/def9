import assert from "node:assert/strict"
import { test } from "node:test"

import {
  defineConfig,
  defineContract,
  defineEntity,
  defineModule,
  definePermissions,
  error,
  mutation,
  query,
  successOutput,
} from "@def9/core"
import { createModuleRunner, defineHandlers } from "@def9/core/server"
import { z, ZodError } from "zod"

import { feedback, getTop } from "./support/feedback.ts"

test("validates paginated query definitions and supplies the standard input defaults", () => {
  const definition = {
    auth: "public",
    paginate: true,
    output: z.object({ title: z.string() }).array(),
  } as const
  const operation = query(definition)
  assert.deepEqual(operation.input.parse({}), {
    pagination: { limit: 20, cursor: undefined },
  })
  assert.deepEqual(operation.input.parse({ limit: "100" }), {
    pagination: { limit: 100, cursor: undefined },
  })
  assert.throws(() => operation.input.parse({ limit: true }), ZodError)
  for (const field of ["limit", "cursor", "pagination"]) {
    assert.throws(
      () => query({ ...definition, input: z.object({ [field]: z.string() }) }),
      ZodError
    )
  }
  // @ts-expect-error The runtime also rejects scalar output schemas.
  assert.throws(() => query({ ...definition, output: z.string() }), ZodError)
  assert.throws(
    () => query({ ...definition, output: z.string().array() }),
    ZodError
  )
})

test("rejects undeclared permissions and requires a provider for protected operations", () => {
  const permissions = definePermissions({
    items: { read: { description: "Read an item" } },
  })
  const read = query({
    auth: permissions.items.read,
    input: z.object({}),
    output: z.object({ secret: z.string() }),
  })
  assert.throws(
    // @ts-expect-error The permission is deliberately absent from the contract.
    () => defineContract({ operations: { read } }),
    /Unknown module permission/
  )
  // Another module's permission is refused even when the name matches.
  const others = definePermissions({
    items: { read: { description: "Read another module's item" } },
  })
  assert.throws(
    () => defineContract({ permissions: others, operations: { read } }),
    /Unknown module permission/
  )
  assert.throws(
    () =>
      defineContract({
        // @ts-expect-error Permissions come from definePermissions().
        permissions: { items: { read: { description: "Read an item" } } },
        operations: {},
      }),
    /Declare permissions with definePermissions/
  )
  assert.throws(
    // @ts-expect-error Access is a permission, not its name.
    () => query({ ...read, auth: "items.read" }),
    ZodError
  )
  const module = defineModule({
    id: "record",
    contract: defineContract({ permissions, operations: { read } }),
  })
  assert.throws(
    () => defineConfig({ modules: [module] }),
    /requires an auth provider/
  )
  assert.throws(
    () =>
      createModuleRunner(
        module,
        defineHandlers(module, { read: () => ({ secret: "value" }) })
      ),
    /requires an auth provider/
  )
})

test("operations default to authenticated callers and explain the missing provider", () => {
  const read = query({ input: z.object({}), output: successOutput })
  const write = mutation({ input: z.object({}), output: successOutput })
  assert.equal(read.auth, "authenticated")
  assert.equal(write.auth, "authenticated")
  assert.equal(query({ ...read, auth: "public" }).auth, "public")
  // @ts-expect-error Only supported authorization modes are accepted.
  assert.throws(() => query({ ...read, auth: "user" }), ZodError)
  const module = defineModule({
    id: "report",
    contract: defineContract({ operations: { read } }),
  })
  assert.equal(module.contract.operations.read.auth, "authenticated")
  assert.throws(
    () => defineConfig({ modules: [module] }),
    (error) =>
      error instanceof ZodError &&
      error.issues[0].message ===
        'Operation report.read requires an auth provider. Operations require an authenticated caller unless they set auth: "public". Install a module that provides one, such as modules: [auth()] from @def9/auth, or set auth: "public" on report.read.'
  )
})

test("validates operation error lists and reserves framework codes", () => {
  const definition = error({
    kind: "conflict",
    message: "The resource is locked",
  })
  // @ts-expect-error The error kind is deliberately invalid.
  assert.throws(() => error({ ...definition, kind: "unknown" }), ZodError)
  assert.throws(
    () => query({ ...getTop, errors: ["NOT_FOUND", "NOT_FOUND"] }),
    ZodError
  )
  assert.throws(
    () => defineContract({ errors: { NOT_FOUND: definition }, operations: {} }),
    /Reserved error code/
  )
  assert.throws(
    () =>
      defineContract({
        // @ts-expect-error The operation declares an unknown error code.
        operations: { getTop: query({ ...getTop, errors: ["UNKNOWN"] }) },
      }),
    /Unknown operation error code/
  )
})

test("infer query output from the contract entity while preserving explicit outputs", () => {
  const entity = defineEntity({ schema: { title: z.string() } })
  const get = query({ auth: "public", input: z.object({}) })
  const list = query({ auth: "public", paginate: true })
  const projection = z.array(z.object({ title: z.string() }))
  const projected = query({
    auth: "public",
    paginate: true,
    output: projection,
  })
  const count = query({
    auth: "public",
    input: z.object({}),
    output: z.object({ count: z.int() }),
  })
  const contract = defineContract({
    entity,
    operations: { get, list, projected, count },
  })
  assert.equal(Object.hasOwn(get, "output"), false)
  assert.equal(Object.hasOwn(list, "output"), false)
  assert.equal(contract.operations.get.output, entity)
  assert.equal(contract.operations.list.output.element, entity)
  assert.equal(contract.operations.projected.output, projection)
  assert.equal(contract.operations.count.output, count.output)
  assert.throws(
    // @ts-expect-error The inferred output has no entity to supply its schema.
    () => defineContract({ operations: { get } }),
    /A query without an output requires a contract entity/
  )
  assert.throws(
    // @ts-expect-error A mutation requires an explicit output schema.
    () => mutation({ auth: "public", input: z.object({}) }),
    ZodError
  )
})

test("query validates auth and requires real Zod input and output schemas", () => {
  // @ts-expect-error The auth mode is deliberately invalid.
  assert.throws(() => query({ ...getTop, auth: "admin" }), ZodError)
  // @ts-expect-error The output is deliberately missing a Zod schema.
  assert.throws(() => query({ ...getTop, output: "string" }), ZodError)
  assert.throws(
    // @ts-expect-error The fake input only resembles a Zod schema.
    () => query({ ...getTop, input: { safeParseAsync: () => {} } }),
    ZodError
  )
})

test("defineContract validates operation names and definitions immediately", () => {
  const operations = { getTop }
  const api = { baseSegment: "auth" }
  assert.deepEqual(defineContract({ api, operations }).api, api)
  const naming = {
    singular: "response",
    plural: "responses",
  }
  assert.deepEqual(defineContract({ naming, operations }).naming, naming)
  assert.throws(
    () =>
      defineContract({
        naming: { ...naming, idPrefix: "res" },
        operations,
      }),
    ZodError
  )
  for (const baseSegment of ["", "Auth", "/auth", "auth/sign-in"]) {
    assert.throws(
      () => defineContract({ api: { baseSegment }, operations }),
      ZodError
    )
  }
  assert.throws(
    () => defineContract({ operations: { "a/b": getTop } }),
    ZodError
  )
  assert.throws(
    () =>
      // @ts-expect-error The nested operation deliberately uses an invalid auth mode.
      defineContract({ operations: { getTop: { ...getTop, auth: "admin" } } }),
    ZodError
  )
})

test("defineModule validates its identifier and nested contract immediately", () => {
  assert.throws(() => defineModule({ ...feedback, id: ".." }), ZodError)
  // @ts-expect-error The nested contract is deliberately incomplete.
  assert.throws(() => defineModule({ ...feedback, contract: {} }), ZodError)
  const contract = defineContract({
    operations: { getTop: getTop },
  })
  assert.equal(defineModule({ ...feedback, contract }).id, "feedback")
  assert.throws(() => query({ ...getTop, collection: true }), ZodError)
  for (const path of [
    "items/top",
    "//items",
    "/Items",
    "/items/",
    "/:id",
    "/{slug}",
    "/foo?limit=2",
  ]) {
    assert.throws(() => query({ ...getTop, path }), ZodError)
    assert.throws(() => mutation({ ...getTop, path }), ZodError)
  }
})

test("naming is optional on the contract and rejected on the module", () => {
  assert.equal(Object.hasOwn(feedback.contract, "naming"), false)
  const naming = {
    singular: "item",
    plural: "feedback-items",
  }
  // @ts-expect-error Naming belongs to the contract.
  assert.throws(() => defineModule({ ...feedback, naming }), ZodError)
  assert.throws(
    () =>
      defineContract({
        ...feedback.contract,
        naming: { ...naming, plural: "feedbackItems" },
      }),
    ZodError
  )
})

test("defineConfig validates module definitions and rejects duplicate IDs", () => {
  // @ts-expect-error The module descriptor is deliberately incomplete.
  assert.throws(() => defineConfig({ modules: [{ id: "broken" }] }), ZodError)
  assert.throws(
    () => defineConfig({ modules: [feedback, { ...feedback }] }),
    /Duplicate module ID: feedback/
  )
  assert.equal(defineConfig({ modules: [feedback] }).modules[0], feedback)
  assert.throws(
    // @ts-expect-error A framework provider requires a callable create method.
    () => defineConfig({ modules: [], framework: { create: "fastify" } }),
    ZodError
  )
  assert.throws(
    // @ts-expect-error A database provider requires a callable open method.
    () => defineConfig({ modules: [], database: { filename: "db.sqlite" } }),
    ZodError
  )
})
