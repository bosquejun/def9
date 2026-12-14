import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import ts from "typescript"

import {
  contractSchema,
  mutationSchema,
  queryOptionFields,
} from "../dist/schemas.js"

test("contract builder hovers show the descriptions from their Zod schemas", () => {
  const filename = fileURLToPath(
    new URL("contract-hovers.fixture.ts", import.meta.url)
  )
  const source = `
    import { defineContract, defineEntity, defineModule, mutation, query } from "def9"
    import { defineHandlers, defineModel, page } from "def9/server"
    import { z } from "zod"

    const entity = defineEntity({ schema: { title: z.string() } })
    const contract = defineContract({
      /*api*/api: { baseSegment: "feedback" },
      /*entity*/entity,
      /*identity*/identity: { singular: "entry", plural: "feedback-entries" },
      /*operations*/operations: {
        list: query({
          /*query-path*/path: "/",
          /*query-auth*/auth: "public",
          /*input*/input: z.object({}),
          /*output*/output: z.array(z.string()),
          /*label*/label: "Titles",
          /*description*/description: "List titles.",
        }),
        paged: query({
          auth: "public",
          /*paginate*/paginate: true,
          input: z.strictObject({ category: z.string() }),
          output: z.string().array(),
        }),
        current: query({
          auth: "public",
          input: z.object({}),
          output: z.string(),
        }),
        update: mutation({
          /*mutation-path*/path: "/{id}",
          /*mutation-auth*/auth: "public",
          /*method*/method: "PATCH",
          input: z.string(),
          output: z.string(),
        }),
      },
    })

    const method: "PATCH" = contract.operations.update.method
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
    // @ts-expect-error Module identity belongs in the contract.
    defineModule({ id: "feedback", identity: { plural: "responses" }, contract })
    const request: z.input<typeof contract.operations.paged.input> = {
      category: "featured",
      limit: "2",
      cursor: "WzIsImFiYyJd",
    }
    defineHandlers(module, {
      paged: ({ input }) => {
        const limit: number = input.pagination.limit
        const category: string = input.category
        const cursor: [string | number, string] | undefined = input.pagination.cursor
        // @ts-expect-error Only raw input has a top-level limit.
        input.limit
        return page([category], limit, (id) => [cursor?.[0] ?? 0, id])
      },
      update: ({ input }) => {
        // @ts-expect-error String input has no vote count field.
        input.votes
        return input.toUpperCase()
      },
    })
  `
  const service = ts.createLanguageService({
    ...ts.sys,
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
    const fields = {
      api: contractSchema.shape.api,
      identity: contractSchema.shape.identity,
      entity: contractSchema.shape.entity,
      operations: contractSchema.shape.operations,
      "query-auth": queryOptionFields.auth,
      "query-path": queryOptionFields.path,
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
