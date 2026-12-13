import assert from "node:assert/strict"
import { test } from "node:test"
import { fileURLToPath } from "node:url"

import ts from "typescript"

import { contractSchema, mutationSchema, querySchema } from "../dist/schemas.js"

test("contract builder hovers show the descriptions from their Zod schemas", () => {
  const filename = fileURLToPath(
    new URL("contract-hovers.fixture.ts", import.meta.url)
  )
  const source = `
    import { defineContract, defineModule, mutation, query } from "def9"
    import { defineHandlers } from "def9/server"
    import { z } from "zod"

    const contract = defineContract({
      /*operations*/operations: {
        list: query({
          /*query-auth*/auth: "public",
          /*collection*/collection: true,
          /*input*/input: z.object({}),
          /*output*/output: z.array(z.string()),
          /*label*/label: "Titles",
          /*description*/description: "List titles.",
        }),
        current: query({
          auth: "public",
          /*singleton*/singleton: true,
          input: z.object({}),
          output: z.string(),
        }),
        update: mutation({
          /*mutation-auth*/auth: "public",
          /*method*/method: "PATCH",
          input: z.string(),
          output: z.string(),
        }),
      },
    })

    const method: "PATCH" = contract.operations.update.method
    const module = defineModule({ id: "feedback", contract })
    defineHandlers(module, {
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
      operations: contractSchema.shape.operations,
      "query-auth": querySchema.shape.auth,
      collection: querySchema.shape.collection,
      input: querySchema.shape.input,
      output: querySchema.shape.output,
      label: querySchema.shape.label,
      description: querySchema.shape.description,
      singleton: querySchema.shape.singleton,
      "mutation-auth": mutationSchema.shape.auth,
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
