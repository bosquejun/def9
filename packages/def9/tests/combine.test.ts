import assert from "node:assert/strict"
import { test } from "node:test"

import {
  combineContracts,
  crud,
  Def9Error,
  defineConfig,
  defineContract,
  defineEntity,
  defineLogger,
  defineModule,
  definePermissions,
  error,
  mutation,
  query,
  resource,
  successOutput,
} from "@def9/core"
import {
  createApp,
  defineHandlers,
  defineServerModule,
} from "@def9/core/server"
import { z } from "zod"

const Note = defineEntity({ schema: { title: z.string() } })
const permissions = definePermissions({
  notes: crud("notes"),
  publish: { description: "Publish notes" },
})
const LOCKED = error({
  kind: "conflict",
  message: "The note is locked",
  details: z.object({ by: z.string() }),
})

const reading = defineContract({
  entity: Note,
  permissions,
  errors: { LOCKED },
  operations: {
    latest: query({ auth: "public", input: z.object({}) }),
    notes: resource(Note, { auth: permissions.notes, operations: ["list"] }),
  },
})
const publishing = defineContract({
  permissions,
  errors: {
    LOCKED,
    ALREADY_PUBLISHED: error({ kind: "conflict", message: "Published" }),
  },
  operations: {
    publish: mutation({
      auth: permissions.publish,
      input: z.object({ id: z.string() }),
      output: successOutput,
      errors: ["LOCKED", "ALREADY_PUBLISHED"],
    }),
  },
})

test("combineContracts() merges features into one typed contract", async () => {
  const contract = combineContracts({
    api: { baseSegment: "notebook" },
    entity: Note,
    contracts: { reading, publishing },
  })
  assert.deepEqual(Object.keys(contract.operations), [
    "latest",
    "notes",
    "publish",
  ])
  assert.deepEqual(Object.keys(contract.errors), [
    "LOCKED",
    "ALREADY_PUBLISHED",
  ])
  assert.deepEqual(contract.permissions, permissions)
  assert.deepEqual(contract.features, {
    reading: { operations: ["latest", "notes"], baseSegment: undefined },
    publishing: { operations: ["publish"], baseSegment: undefined },
  })
  assert.equal(contract.api.baseSegment, "notebook")
  // Each feature's entity fills in its own query outputs.
  const output: typeof Note = contract.operations.latest.output
  assert.equal(output, Note)
  const required: "publish" = contract.operations.publish.auth.name
  assert.equal(required, "publish")

  const module = defineModule({
    id: "notebook",
    contract: combineContracts({ contracts: { publishing } }),
  })
  const app = createApp(
    defineConfig({
      logger: defineLogger({ write() {} }),
      modules: [
        defineServerModule(module, {
          auth: {
            resolve: () => null,
            hasPermission: (_, name) => name === "notebook:publish",
          },
        }),
      ],
    }),
    defineHandlers(module, {
      publish({ input, error }) {
        // @ts-expect-error LOCKED requires typed details.
        if (input.id === "never") throw error("LOCKED")
        throw error("LOCKED", { by: input.id })
      },
    })
  )
  await app.start()
  try {
    await assert.rejects(
      app.api(module).as({ id: "ada" }).publish({ id: "n1" }),
      (failure: unknown) => {
        assert.ok(failure instanceof Def9Error)
        assert.equal(failure.code, "LOCKED")
        assert.deepEqual(failure.details, { by: "n1" })
        return true
      }
    )
  } finally {
    await app.close()
  }
})

test("combineContracts() rejects repeated operations and conflicting definitions", () => {
  const again = defineContract({
    operations: {
      latest: query({ input: z.object({}), output: successOutput }),
    },
  })
  assert.throws(
    // @ts-expect-error Both features define latest.
    () => combineContracts({ contracts: { reading, again } }),
    /both define operation latest/
  )

  const otherError = defineContract({
    errors: { LOCKED: error({ kind: "conflict", message: "Other" }) },
    operations: {},
  })
  assert.throws(
    () => combineContracts({ contracts: { reading, otherError } }),
    /define error LOCKED differently/
  )
  const otherPermissions = (definition: object) =>
    defineContract({
      permissions: definePermissions({ ...definition }),
      operations: {},
    })
  assert.throws(
    () =>
      combineContracts({
        contracts: {
          reading,
          other: otherPermissions({
            notes: { list: { description: "Other" } },
          }),
        },
      }),
    /define permission notes\.list differently/
  )
  assert.throws(
    () =>
      combineContracts({
        contracts: {
          reading,
          other: otherPermissions({ publish: { description: "Other" } }),
        },
      }),
    /define permission publish differently/
  )
})

test("features can add to the same permission group", () => {
  const archive = definePermissions({
    notes: { archive: { description: "Archive notes" } },
  })
  const contract = combineContracts({
    contracts: {
      reading,
      archiving: defineContract({
        permissions: archive,
        operations: {
          archive: mutation({
            auth: archive.notes.archive,
            input: z.object({}),
            output: successOutput,
          }),
        },
      }),
    },
  })
  assert.equal(contract.permissions.notes.archive.name, "notes.archive")
  assert.equal(contract.permissions.notes.list.name, "notes.list")
})

test("a feature can set its REST base, but only the combined contract names the module", () => {
  const routed = defineContract({
    api: { baseSegment: "elsewhere" },
    operations: {},
  })
  const combined = combineContracts({ contracts: { routed } })
  assert.equal(combined.features.routed.baseSegment, "elsewhere")
  assert.equal(Object.hasOwn(combined, "api"), false)
  const named = defineContract({ naming: { plural: "pages" }, operations: {} })
  assert.throws(
    // @ts-expect-error naming describes the whole module.
    () => combineContracts({ contracts: { named } }),
    /Set naming in combineContracts/
  )
  assert.throws(
    // @ts-expect-error At least one contract is required.
    () => combineContracts({ contracts: {} }),
    z.ZodError
  )
  assert.throws(
    () =>
      defineContract({
        operations: {
          // @ts-expect-error A feature declares the errors its operations use.
          publish: mutation({
            input: z.object({}),
            output: successOutput,
            errors: ["LOCKED"],
          }),
        },
      }),
    /Unknown operation error code/
  )
})
