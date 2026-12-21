// Writes the tables that module and reference pages include, and the counts on
// the landing page, from the contracts and environment declarations, so the
// site can't fall behind them.
import { mkdir, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import admin from "@def9/admin"
import auth, { authEnv } from "@def9/auth"
import { fastifyEnv } from "@def9/fastify"
import feedback from "@def9/feedback"
import { createRouteTable } from "@def9/http/routes"
import organizations from "@def9/organizations"
import { sqliteEnv } from "@def9/sqlite"
import type { EnvDefinition, Module } from "def9"
import { listOperations } from "def9/adapters"

// The core keeps its own declaration internal.
import { databaseEnv } from "../../../packages/def9/dist/app/env.js"

const output = join(import.meta.dirname, "../content/generated")

/** Text from a contract, safe inside a Markdown table in MDX. */
const cell = (text: string) => text.replace(/[|<>{}]/g, (sign) => `\\${sign}`)

function table(head: string[], rows: string[][]) {
  const line = (cells: string[]) => `| ${cells.join(" | ")} |`
  return [head, head.map(() => "---"), ...rows].map(line).join("\n")
}

/** What each operation a `resource()` generates does, since none has its own description. */
const resourceDescriptions: Record<string, string> = {
  list: "Lists records a page at a time, newest first.",
  get: "Gets one record.",
  getMany: "Gets up to 100 records by ID.",
  create: "Creates a record.",
  update: "Changes the fields you send.",
  remove: "Removes a record.",
}

function describeAccess(id: string, access: unknown) {
  if (access === "public") return "Anyone"
  if (typeof access === "object" && access && "name" in access)
    return `\`${id}:${access.name}\``
  return "Signed in"
}

/** One table of operations per feature, or a single one for a small contract. */
function operationTables({ id, contract }: Module) {
  const listing = listOperations(id, contract)
  const features = new Map<string, string[][]>()
  for (const [name, route] of createRouteTable(listing).byOperation) {
    const operation = listing.operationDefinition(name)
    const description =
      operation?.description ?? resourceDescriptions[name.split(".")[1] ?? ""]
    if (!operation || !description)
      throw new Error(`Describe ${id}.${name} in its contract`)
    const feature = listing.operationFeature(name) ?? "operations"
    const path = route.pathname + (route.item ? "/{id}" : "")
    const row = [
      `\`${name}\``,
      `\`${route.method} ${path}\``,
      describeAccess(id, operation.auth),
      cell(description),
    ]
    features.set(feature, [...(features.get(feature) ?? []), row])
  }
  return Array.from(features, ([feature, rows]) => ({
    name: feature,
    text: table(
      ["Operation", "Request", "Who may call it", "What it does"],
      rows
    ),
  }))
}

function permissionTable({ id, contract }: Module) {
  const rows = Object.values(contract.permissions ?? {})
    .flatMap((entry) => ("name" in entry ? [entry] : Object.values(entry)))
    .map(({ name, description }) => [
      `\`${id}:${name}\``,
      cell(String(description)),
    ])
  return rows.length ? table(["Permission", "Allows"], rows) : undefined
}

function errorTable({ contract }: Module) {
  const rows = Object.entries(contract.errors ?? {}).map(
    ([code, { kind, message }]) => [`\`${code}\``, `\`${kind}\``, cell(message)]
  )
  return rows.length ? table(["Code", "Kind", "Message"], rows) : undefined
}

function envTable({ schema }: EnvDefinition) {
  return table(
    ["Variable", "What it sets"],
    Object.entries(schema.shape).map(([name, field]) => {
      const { secret } = field.meta() ?? {}
      return [
        `\`${name}\``,
        cell(field.description ?? "") + (secret ? " **Secret.**" : ""),
      ]
    })
  )
}

async function write(path: string, text: string) {
  const file = join(output, `${path}.mdx`)
  await mkdir(dirname(file), { recursive: true })
  await writeFile(file, text + "\n")
}

/** How many operations and permissions each module has, for the landing page. */
function facts({ id, contract }: Module) {
  const permissions = Object.values(contract.permissions ?? {})
  return {
    id,
    operations: listOperations(id, contract).operationNames.length,
    permissions: permissions.flatMap((entry) =>
      "name" in entry ? [entry] : Object.values(entry)
    ).length,
  }
}

const modules = [auth, organizations, feedback, admin] as Module[]

await rm(output, { recursive: true, force: true })
for (const module of modules) {
  for (const { name, text } of operationTables(module))
    await write(`${module.id}/${name}`, text)
  const permissions = permissionTable(module)
  if (permissions) await write(`${module.id}/permissions`, permissions)
  const errors = errorTable(module)
  if (errors) await write(`${module.id}/errors`, errors)
}
await writeFile(
  join(output, "modules.json"),
  JSON.stringify(modules.map(facts), null, 2) + "\n"
)
for (const [name, definition] of Object.entries({
  auth: authEnv,
  server: fastifyEnv,
  sqlite: sqliteEnv,
  database: databaseEnv,
}))
  await write(`environment/${name}`, envTable(definition as EnvDefinition))
