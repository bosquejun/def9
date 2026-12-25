import { readFile, writeFile } from "node:fs/promises"
import ts from "typescript"
import { z } from "zod"

import { configPath } from "../init/files.ts"
import { findPackageManager, readPackage } from "../init/project.ts"
import { install } from "./init.ts"

/** The names that `def9 add` accepts. */
export const official = z.enum([
  "auth",
  "organizations",
  "billing",
  "plan-limits",
  "admin",
])
type Official = z.infer<typeof official>

/** The name a config imports a module by: `plan-limits` is `planLimits`. */
const importName = (name: Official) =>
  name.replace(/-([a-z])/g, (_, letter: string) => letter.toUpperCase())

/** Only edit a literal config. Keep formatting, comments and option expressions. */
export function register(source: string, name: Official) {
  const importedAs = importName(name)
  const file = ts.createSourceFile(
    configPath,
    source,
    ts.ScriptTarget.Latest,
    true
  )
  const unsupported = new Error(
    "Expected export default defineConfig({ modules: [...] }) with explicit module calls. Register " +
      importedAs +
      "() manually in " +
      configPath +
      "."
  )
  // The parser recovers missing delimiters. Never splice into a recovered tree.
  const diagnostics = ts.transpileModule(source, {
    fileName: configPath,
    reportDiagnostics: true,
    compilerOptions: {
      target: ts.ScriptTarget.ESNext,
      module: ts.ModuleKind.ESNext,
    },
  }).diagnostics
  if (diagnostics?.some((d) => d.category === ts.DiagnosticCategory.Error)) {
    throw new Error(
      "Fix syntax errors in " + configPath + " before adding a module."
    )
  }
  const exported = file.statements.find(ts.isExportAssignment)?.expression
  if (
    !exported ||
    !ts.isCallExpression(exported) ||
    exported.expression.getText(file) !== "defineConfig"
  )
    throw unsupported
  const config = exported.arguments[0]
  if (
    !config ||
    !ts.isObjectLiteralExpression(config) ||
    config.properties.some(ts.isSpreadAssignment)
  )
    throw unsupported
  const fields = config.properties.filter(
    (p) => p.name?.getText(file) === "modules"
  )
  if (
    fields.length !== 1 ||
    !ts.isPropertyAssignment(fields[0]) ||
    !ts.isArrayLiteralExpression(fields[0].initializer)
  )
    throw unsupported
  const modules = fields[0].initializer
  if (
    !modules.elements.every(
      (e) => ts.isCallExpression(e) && ts.isIdentifier(e.expression)
    )
  )
    throw unsupported

  const pkg = "@def9/" + name
  const existing = file.statements
    .filter(ts.isImportDeclaration)
    .find(
      (i) =>
        ts.isStringLiteral(i.moduleSpecifier) && i.moduleSpecifier.text === pkg
    )
  const binding = existing?.importClause?.name?.text
  if (existing && (!binding || existing.importClause?.isTypeOnly))
    throw unsupported
  const local = binding ?? importedAs
  if (
    binding &&
    modules.elements.some(
      (e) => ts.isCallExpression(e) && e.expression.getText(file) === local
    )
  )
    return source
  if (!binding) {
    function check(node: ts.Node) {
      if (ts.isIdentifier(node) && node.text === importedAs)
        throw new Error(
          "The name " +
            importedAs +
            " is in use. Import " +
            pkg +
            " with a different default name and retry."
        )
      ts.forEachChild(node, check)
    }
    check(file)
  }
  const eol = source.includes("\r\n") ? "\r\n" : "\n"
  const last = modules.elements.at(-1)
  const offset = last?.end ?? modules.getStart(file) + 1
  const updated =
    source.slice(0, offset) +
    (last ? ", " : "") +
    local +
    "()" +
    source.slice(offset)
  if (binding) return updated
  const before = file.statements[0].getStart(file)
  return (
    updated.slice(0, before) +
    "import " +
    local +
    ' from "' +
    pkg +
    '"' +
    eol +
    updated.slice(before)
  )
}

export async function add(value: string, version: string) {
  const name = official.parse(value.replace(/^@def9\//, ""))
  const project = await readPackage()
  if (!project) throw new Error("Run def9 init first.")
  const source = await readFile(configPath, "utf8")
  const next = register(source, name)
  const pkg = "@def9/" + name
  const installed = project.data.dependencies
  if (!installed?.[pkg])
    await install(await findPackageManager(), [pkg + "@" + version], false)
  if (next !== source) {
    if ((await readFile(configPath, "utf8")) !== source)
      throw new Error(
        "The config changed during installation. Run the command again."
      )
    await writeFile(configPath, next)
  }
  console.log(
    pkg +
      " registered in " +
      configPath +
      ". Run def9 check to validate the app."
  )
}
