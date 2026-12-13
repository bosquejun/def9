import { readFile, writeFile } from "node:fs/promises"

import ts from "typescript"

import { contractSchema, mutationSchema, querySchema } from "../dist/schemas.js"

const optionSchemas = new Map([
  ["ContractOptions", contractSchema],
  ["OperationOptions", querySchema],
  ["QueryOptions", querySchema],
  ["MutationOptions", mutationSchema],
])

const path = new URL("../dist/index.d.ts", import.meta.url)
const declaration = await readFile(path, "utf8")
const source = ts.createSourceFile(
  "index.d.ts",
  declaration,
  ts.ScriptTarget.Latest,
  true
)

for (const node of source.statements) {
  if (!ts.isInterfaceDeclaration(node)) continue
  const schema = optionSchemas.get(node.name.text)
  if (!schema) continue

  for (const field of node.members) {
    if (!ts.isPropertySignature(field) || !ts.isIdentifier(field.name)) continue
    if (ts.getJSDocCommentsAndTags(field).length) continue
    const description = schema.shape[field.name.text]?.description
    if (!description) continue

    const text = description.replaceAll("*/", "*\\/").replace(/\r?\n/g, "\n * ")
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
