import { readFile, writeFile } from "node:fs/promises"

import ts from "typescript"

import { combinedContractOptionsSchema } from "../dist/contract/combine.js"
import { contractSchema } from "../dist/contract/contract.js"
import {
  mutationSchema,
  queryOptionFields,
} from "../dist/contract/operations.js"
import { resourceOptionsSchema } from "../dist/contract/resource.js"

// Declaration files and the option interfaces whose fields take their JSDoc
// from the matching Zod schema descriptions.
const declarations = new Map([
  [
    "contract/combine.d.ts",
    new Map([["CombinedContractOptions", combinedContractOptionsSchema]]),
  ],
  ["contract/contract.d.ts", new Map([["ContractOptions", contractSchema]])],
  [
    "contract/operations.d.ts",
    new Map([
      ["OperationOptions", { shape: queryOptionFields }],
      ["PaginatedQueryOptions", { shape: queryOptionFields }],
      ["MutationOptions", mutationSchema],
    ]),
  ],
  [
    "contract/resource.d.ts",
    new Map([["ResourceOptions", resourceOptionsSchema]]),
  ],
])

for (const [file, optionSchemas] of declarations) {
  const path = new URL(`../dist/${file}`, import.meta.url)
  const declaration = await readFile(path, "utf8")
  const source = ts.createSourceFile(
    file,
    declaration,
    ts.ScriptTarget.Latest,
    true
  )

  for (const node of source.statements) {
    if (!ts.isInterfaceDeclaration(node)) continue
    const schema = optionSchemas.get(node.name.text)
    if (!schema) continue

    for (const field of node.members) {
      if (!ts.isPropertySignature(field) || !ts.isIdentifier(field.name))
        continue
      if (ts.getJSDocCommentsAndTags(field).length) continue
      const description = schema.shape[field.name.text]?.description
      if (!description) continue

      const text = description
        .replaceAll("*/", "*\\/")
        .replace(/\r?\n/g, "\n * ")
      ts.addSyntheticLeadingComment(
        field,
        ts.SyntaxKind.MultiLineCommentTrivia,
        `* ${text} `,
        true
      )
    }
  }

  const documented = ts.createPrinter().printFile(source)
  if (documented !== declaration) await writeFile(path, documented)
}
