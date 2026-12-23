import { readFile, writeFile, mkdir, readdir } from "node:fs/promises"
import ts from "typescript"
import { z } from "zod"
import { readBuildScript, startProjectBuild } from "../build.ts"
import { startAppScript } from "./app-script.ts"
import { checkedPath } from "./ui.ts"

const slug = z.string().regex(/^[a-zA-Z][a-zA-Z0-9_-]*$/)
const pageSchema = z.enum(["list", "create", "detail"])
const snapshot = z.object({
  module: slug,
  resource: slug,
  page: pageSchema,
  fields: z.record(z.string(), z.string()),
})
const folder = ".def9/screens"
type Snapshot = z.infer<typeof snapshot>

async function compile() {
  if ((await readBuildScript()) !== "build:source")
    throw new Error("Define build:source to compile your module.")
  if ((await startProjectBuild("build:source").exited).code !== 0)
    throw new Error("Fix compilation errors before generating screens.")
}

// Read browser contracts in the app process. Never load a module's admin code.
async function inspect(module: string, resource: string) {
  let result: unknown
  const { code } = await startAppScript(
    `
 const {z}=await import("zod")
 const {contract}=await import("./dist/modules/${module}/contract.js")
 const entry=contract.operations[${JSON.stringify(resource)}]
 if(entry?.kind!=="resource"||!entry.operations.list)throw new Error("Expected a resource with a list operation")
 const fields={}
 for(const [name,op] of Object.entries(entry.operations)){
   if(!op)continue
   fields[name]=JSON.stringify([typeof op.auth==="string"?op.auth:op.auth.name,op.tenant])
   const shape=op.input.shape??{}
   for(const [key,value] of Object.entries(shape)){
     fields[name+"."+key]=JSON.stringify(z.toJSONSchema(value,{io:"input",unrepresentable:"any"}))+"|"+value.type
   }
 }
 for(const [key,value] of Object.entries(entry.entity.shape)){
   fields["entity."+key]=JSON.stringify(z.toJSONSchema(value,{unrepresentable:"any"}))
 }
 process.send(fields)
 `,
    [],
    {
      onMessage(message) {
        result = message
      },
    }
  ).exited
  if (code !== 0) throw new Error("Cannot inspect " + module + "/" + resource)
  return snapshot.shape.fields.parse(result)
}

function object(node: ts.Node | undefined) {
  if (!node || !ts.isObjectLiteralExpression(node))
    throw new Error("Expected an explicit object literal in defineAdmin.")
  return node
}
function properties(node: ts.ObjectLiteralExpression) {
  const map = new Map<string, ts.Expression>()
  for (const prop of node.properties) {
    if (
      !ts.isPropertyAssignment(prop) ||
      !(ts.isStringLiteral(prop.name) || ts.isIdentifier(prop.name))
    )
      throw new Error(
        "Use explicit keys in the admin definition before ejecting."
      )
    if (map.has(prop.name.text))
      throw new Error("Duplicate admin key " + prop.name.text)
    map.set(prop.name.text, prop.initializer)
  }
  return map
}
function literal(node: ts.Node | undefined) {
  if (!node || !ts.isStringLiteral(node))
    throw new Error("Use string literals for resource names and routes.")
  return node.text
}
function registration(source: string, requested?: string) {
  const file = ts.createSourceFile(
    "index.ts",
    source,
    ts.ScriptTarget.Latest,
    true
  )
  const calls: ts.CallExpression[] = []
  function visit(node: ts.Node) {
    if (
      ts.isCallExpression(node) &&
      node.expression.getText(file) === "defineAdmin"
    )
      calls.push(node)
    ts.forEachChild(node, visit)
  }
  visit(file)
  if (calls.length !== 1) throw new Error("Expected one defineAdmin call.")
  const root = object(calls[0].arguments[1])
  const props = properties(root)
  const list = props.get("resources")
  if (!list || !ts.isArrayLiteralExpression(list))
    throw new Error("Register a resources array in defineAdmin first.")
  const candidates = list.elements
    .map((n) => properties(object(n)))
    .filter((entry) => !requested || literal(entry.get("name")) === requested)
  if (candidates.length !== 1)
    throw new Error("Select a registered resource with --resource.")
  const entry = candidates[0]
  if (
    entry.has("settings") &&
    entry.get("settings")!.kind !== ts.SyntaxKind.FalseKeyword
  )
    throw new Error("Settings resources require a manual override.")
  const resource = slug.parse(literal(entry.get("name")))
  const to = literal(entry.get("to"))
  const pages = props.has("pages") ? object(props.get("pages")) : undefined
  const existing = pages ? properties(pages) : new Map()
  return {
    resource,
    to,
    existing,
    insert(loaders: string[]) {
      const start = (pages ?? root).getStart(file) + 1
      const text = loaders.join(",\n    ")
      const addition = pages
        ? "\n    " + text + ",\n    "
        : "\n  pages: {\n    " + text + ",\n  },"
      return source.slice(0, start) + addition + source.slice(start)
    },
  }
}

export async function writeScreens(
  input: string,
  options: { resource?: string; page?: string },
  eject: boolean
) {
  const module = slug.parse(input)
  const base = "src/modules/" + module + "/admin"
  const index = base + "/index.ts"
  await checkedPath(index)
  const source = await readFile(index, "utf8")
  const { resource, to, existing, insert } = registration(
    source,
    options.resource
  )
  await compile()
  const fields = await inspect(module, resource)
  const template = await readFile(
    new URL("../registry/screen.txt", import.meta.url),
    "utf8"
  )
  const loaders: string[] = []
  const plans = []
  for (const page of options.page
    ? [pageSchema.parse(options.page)]
    : pageSchema.options) {
    const view = page === "detail" ? "get" : page
    const route =
      page === "list"
        ? to
        : (to === "/" ? "" : to) + (page === "detail" ? "/$id" : "/new")
    if (!Object.hasOwn(fields, view) || existing.has(route)) {
      if (options.page)
        throw new Error("Page is unavailable or already customized: " + route)
      continue
    }
    const file = resource + "-" + page + ".tsx"
    const path = base + "/" + file
    const record = folder + "/" + module + "." + resource + "." + page + ".json"
    await checkedPath(path)
    await checkedPath(record)
    const text = `import admin from "./index.ts"
import { resourceOf } from "@def9/admin-kit/resources"
${template}
const config: ResourcePage = admin.resources.find(item => item.name === "${resource}")!
const resource = resourceOf(admin.contract, config.name)
const Screen = createResourcePage(admin.contract, resource, config, "${view}")
export default Screen
`
    const data =
      JSON.stringify(
        snapshot.parse({ module, resource, page, fields }),
        null,
        2
      ) + "\n"
    const optional = async (file: string) =>
      readFile(file, "utf8").catch((error) => {
        if (error.code !== "ENOENT") throw error
      })
    const before = await optional(path)
    const previous = await optional(record)
    if (before !== undefined || previous !== undefined) {
      if (!eject || before !== text || previous !== data)
        throw new Error("Kept existing source or snapshot for " + path)
    } else plans.push({ path, text, record, data })
    loaders.push(JSON.stringify(route) + ': () => import("./' + file + '")')
  }
  if (!loaders.length) throw new Error("No automatic routes to replace.")
  if ((await readFile(index, "utf8")) !== source)
    throw new Error("Admin definition changed during generation.")
  await mkdir(folder, { recursive: true })
  for (const plan of plans) {
    await writeFile(plan.path, plan.text, { flag: "wx" })
    await writeFile(plan.record, plan.data, { flag: "wx" })
    console.log("Created " + plan.path)
  }
  if (eject) await writeFile(index, insert(loaders))
}

export async function checkScreens() {
  const files = await readdir(folder).catch((error) => {
    if (error.code === "ENOENT") return []
    throw error
  })
  if (!files.length) {
    console.log("No generated screens to check.")
    return
  }
  await compile()
  const seen = new Map<string, Snapshot["fields"]>()
  const changes: string[] = []
  for (const file of files.sort()) {
    if (!file.endsWith(".json")) continue
    const { module, resource, page, fields } = snapshot.parse(
      JSON.parse(await readFile(folder + "/" + file, "utf8"))
    )
    const key = module + "/" + resource
    const current = seen.get(key) ?? (await inspect(module, resource))
    seen.set(key, current)
    for (const field of new Set([
      ...Object.keys(fields),
      ...Object.keys(current),
    ])) {
      if (fields[field] === current[field]) continue
      const kind =
        fields[field] === undefined
          ? "added"
          : current[field] === undefined
            ? "removed"
            : "changed"
      changes.push(key + " " + page + ": " + kind + " " + field)
    }
  }
  if (changes.length) throw new Error(changes.join("\n"))
  console.log("Screen contracts match.")
}
