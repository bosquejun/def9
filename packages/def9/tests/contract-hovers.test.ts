import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import ts from "typescript"

import { contractSchema } from "../dist/contract/contract.js"
import {
  mutationSchema,
  queryOptionFields,
} from "../dist/contract/operations.js"

test("contract builder hovers show the descriptions from their Zod schemas", () => {
  const filename = fileURLToPath(
    new URL("contract-hovers.fixture.ts", import.meta.url)
  )
  const source = `
    import { defineContract, defineEntity, defineModule, definePermissions, error, mutation, query } from "@def9/core"
    import { defineHandlers, defineModel, defineService, page } from "@def9/core/server"
    import { z } from "zod"

    const entity = defineEntity({ schema: { title: z.string() } })
    const permissions = definePermissions({
      items: { read: { description: "Read items" } },
    })
    const protectedQuery = query({
      auth: permissions.items./*permission*/read,
      input: z.object({}),
      output: z.object({ title: z.string() }),
    })
    const otherPermissions = definePermissions({
      items: { write: { description: "Write items" } },
    })
    // @ts-expect-error Only declared permissions exist.
    permissions.items.reed
    const foreignQuery = query({
      auth: otherPermissions.items.write,
      input: z.object({}),
      output: z.object({ title: z.string() }),
    })
    // @ts-expect-error The permission must be one the contract declares.
    defineContract({ permissions, operations: { foreignQuery } })
    const unknownErrorQuery = query({
      auth: "public",
      input: z.object({}),
      output: z.object({ title: z.string() }),
      errors: ["UNKNOWN"],
    })
    // @ts-expect-error Errors must refer to built-in or module error codes.
    defineContract({ operations: { unknownErrorQuery } })
    const inferred = query({ auth: "public", input: z.object({}) })
    // @ts-expect-error Inferred output requires an entity in the contract.
    defineContract({ operations: { inferred } })
    const contract = defineContract({
      /*api*/api: { baseSegment: "feedback" },
      /*entity*/entity,
      /*naming*/naming: { singular: "entry", plural: "feedback-entries" },
      /*permissions*/permissions,
      /*module-errors*/errors: {
        LOCKED: error({ kind: "conflict", message: "Locked", details: z.object({ id: z.string() }) }),
      },
      /*operations*/operations: {
        protectedQuery,
        inferred,
        inferredList: query({ auth: "public", paginate: true }),
        list: query({
          /*query-path*/path: "/",
          /*query-auth*/auth: "public",
          /*errors*/errors: ["NOT_FOUND", "LOCKED"],
          /*input*/input: z.object({}),
          /*output*/output: z.array(z.object({ title: z.string() })),
          /*label*/label: "Titles",
          /*description*/description: "List titles.",
        }),
        paged: query({
          auth: "public",
          /*paginate*/paginate: true,
          input: z.strictObject({ category: z.string() }),
          output: z.object({ title: z.string() }).array(),
        }),
        current: query({
          auth: "public",
          input: z.object({}),
          output: z.object({ title: z.string() }),
        }),
        signedIn: query({ input: z.object({}), output: z.object({ title: z.string() }) }),
        signedInWrite: mutation({ input: z.string(), output: z.object({ title: z.string() }) }),
        update: mutation({
          /*mutation-path*/path: "/{id}",
          /*mutation-auth*/auth: "public",
          /*method*/method: "PATCH",
          input: z.string(),
          output: z.object({ title: z.string() }),
        }),
      },
    })

    const inferredOutput: typeof entity = contract.operations.inferred.output
    const inferredElement: typeof entity = contract.operations.inferredList.output.element
    // @ts-expect-error An explicit projection keeps its type instead of getting the entity defaults.
    const projectedElement: typeof entity = contract.operations.paged.output.element
    const method: "PATCH" = contract.operations.update.method
    const defaultAccess: "authenticated" = contract.operations.signedIn.auth
    const defaultWriteAccess: "authenticated" = contract.operations.signedInWrite.auth
    // @ts-expect-error Success data is an object, never a scalar.
    query({ auth: "public", input: z.object({}), output: z.string() })
    // @ts-expect-error "user" is not an access level. Use "authenticated".
    query({ auth: "user", input: z.object({}), output: z.object({ title: z.string() }) })
    const module = defineModule({ id: "feedback", contract })
    const model = defineModel(module, { columns: { privateNote: z.string() } })
    const table: "feedback_entries" = model.table
    const column: "id" = model.primaryKey.column
    const privateNote: string = model.schema.shape.privateNote.parse("internal")
    const createdAt: string = model.schema.shape.createdAt.parse("2026-01-01T00:00:00Z")
    // @ts-expect-error The entity exposes public columns only.
    entity.shape.privateNote
    const modelId: string = model.schema.shape.id.parse("000000000000000000001")
    // @ts-expect-error The storage schema uses the standard ID column.
    model.schema.shape.entry_id
    // @ts-expect-error Module naming belongs in the contract.
    defineModule({ id: "feedback", naming: { plural: "responses" }, contract })
    const request: z.input<typeof contract.operations.paged.input> = {
      category: "featured",
      limit: "2",
      cursor: "WzIsImFiYyJd",
    }
    defineService(module, {
      setup: ({ appError }) => ({
        fail() {
          appError(/*service-error-code*/"LOCKED", "Internal message", { id: "abc" })
          // @ts-expect-error Service codes come from the module contract.
          appError("LOCKEDD", "Misspelled code")
          // @ts-expect-error LOCKED requires typed details.
          appError("LOCKED", "Internal message", { id: 123 })
          return appError("LOCKED", "Internal message", { id: "abc" })
        },
      }),
    })
    const record: z.output<typeof entity> = entity.parse({})
    defineHandlers(module, {
      inferred: () => record,
      inferredList: ({ input }) => page([record], input.pagination.limit, ({ id }) => [id, id]),
      list: ({ error }) => {
        error("NOT_FOUND")
        error("LOCKED", { id: "abc" })
        // @ts-expect-error LOCKED requires typed details.
        error("LOCKED", { id: 123 })
        // @ts-expect-error The handler can only raise codes declared by this operation.
        error("INTERNAL")
        return []
      },
      protectedQuery: ({ authUser }) => ({ title: authUser.id }),
      signedIn: ({ authUser }) => ({ title: authUser.id }),
      signedInWrite: ({ authUser }) => ({ title: authUser.id }),
      current: ({ authUser }) => {
        // @ts-expect-error A public call can have no user.
        return { title: authUser.id }
      },
      paged: ({ input }) => {
        const limit: number = input.pagination.limit
        const category: string = input.category
        const cursor: [string | number, string] | undefined = input.pagination.cursor
        // @ts-expect-error Only raw input has a top-level limit.
        input.limit
        return page([{ title: category }], limit, ({ title }) => [cursor?.[0] ?? 0, title])
      },
      update: ({ input }) => {
        // @ts-expect-error String input has no vote count field.
        input.votes
        return { title: input.toUpperCase() }
      },
    })
  `
  const service = ts.createLanguageService({
    ...ts.sys,
    useCaseSensitiveFileNames: () => ts.sys.useCaseSensitiveFileNames,
    getScriptFileNames: () => [filename],
    getScriptVersion: () => "0",
    getCompilationSettings: () => ({
      module: ts.ModuleKind.NodeNext,
      target: ts.ScriptTarget.ES2022,
      strict: true,
      skipLibCheck: true,
    }),
    getDefaultLibFileName: ts.getDefaultLibFilePath,
    getScriptSnapshot(file) {
      const content = file === filename ? source : ts.sys.readFile(file)
      return content === undefined
        ? undefined
        : ts.ScriptSnapshot.fromString(content)
    },
  })
  try {
    assert.deepEqual(service.getSemanticDiagnostics(filename), [])
    const marker = "/*service-error-code*/"
    const codePosition = source.indexOf(marker) + marker.length + 1
    const codes = service.getCompletionsAtPosition(filename, codePosition, {})
    assert.ok(codes?.entries.some(({ name }) => name === "LOCKED"))
    const permissionMarker = "/*permission*/"
    const permissions = service.getCompletionsAtPosition(
      filename,
      source.indexOf(permissionMarker) + permissionMarker.length,
      {}
    )
    assert.deepEqual(
      permissions?.entries.map(({ name }) => name),
      ["read"]
    )
    const fields = {
      api: contractSchema.shape.api,
      naming: contractSchema.shape.naming,
      entity: contractSchema.shape.entity,
      operations: contractSchema.shape.operations,
      permissions: contractSchema.shape.permissions,
      "module-errors": contractSchema.shape.errors,
      "query-auth": queryOptionFields.auth,
      "query-path": queryOptionFields.path,
      errors: queryOptionFields.errors,
      input: queryOptionFields.input,
      output: queryOptionFields.output,
      label: queryOptionFields.label,
      description: queryOptionFields.description,
      paginate: queryOptionFields.paginate,
      "mutation-auth": mutationSchema.shape.auth,
      "mutation-path": mutationSchema.shape.path,
      method: mutationSchema.shape.method,
    }
    for (const [field, schema] of Object.entries(fields)) {
      const marker = `/*${field}*/`
      const offset = source.indexOf(marker)
      const info = service.getQuickInfoAtPosition(
        filename,
        offset + marker.length
      )
      assert.ok(schema.description, `Missing Zod description for ${field}`)
      assert.equal(
        ts.displayPartsToString(info?.documentation),
        schema.description,
        field
      )
    }
  } finally {
    service.dispose()
  }
})
