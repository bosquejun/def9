// Writes the tables that module and reference pages include, and the counts on
// the landing page, from the contracts and environment declarations, so the
// site can't fall behind them. Also writes when each page last changed.
import { mkdir, readFile, rm, writeFile } from "node:fs/promises"
import { dirname, join } from "node:path"

import admin from "@def9/admin"
import auth, { authEnv } from "@def9/auth"
import billing, { billingEnv } from "@def9/billing"
import type { EnvDefinition, Module } from "@def9/core"
import { listOperations } from "@def9/core/adapters"
import { fastifyEnv } from "@def9/fastify"
import { createRouteTable } from "@def9/http/routes"
import organizations from "@def9/organizations"
import planLimits from "@def9/plan-limits"
import { postgresEnv } from "@def9/postgres"
import { redisEnv } from "@def9/redis"
import { sqliteEnv } from "@def9/sqlite"
import { upstashEnv } from "@def9/upstash"

import { frontmatter } from "fumadocs-core/content/md/frontmatter"
import ts from "typescript"
import { z } from "zod"

import { createProgram } from "../../cli/src/cli.ts"
import { appConfigSchema } from "../../../packages/def9/dist/app/config.js"

// The core keeps its own declaration internal, as billing does its events.
import { databaseEnv } from "../../../packages/def9/dist/app/env.js"
import { stripeEvents } from "../../../packages/modules/billing/dist/stripe/events.js"
import { packages } from "../../../scripts/packages.mjs"
import { githubUrl } from "../src/lib/shared.ts"
import { buildRegistry } from "../../../packages/registry/build.ts"
import { pageDates } from "./dates.ts"
import {
  adapterSchema,
  directoryCards,
  exampleListing,
  listingSchema,
  manifestSchema,
} from "./directory.ts"
import { countDownloads } from "./downloads.ts"

const content = join(import.meta.dirname, "../content")
const output = join(content, "generated")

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
      "webhook" in operation && operation.webhook
        ? "The service that signs it"
        : describeAccess(id, operation.auth),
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

/** What a module announces, and what a listener learns about it. */
function eventTable({ contract }: Module) {
  const rows = Object.entries(contract.events ?? {}).map(
    ([name, { payload, description = "" }]) => [
      `\`${name}\``,
      cell(description),
      payload instanceof z.ZodObject
        ? Object.keys(payload.shape)
            .map((field) => `\`${field}\``)
            .join(", ")
        : "",
    ]
  )
  return rows.length
    ? table(["Event", "When", "What it carries"], rows)
    : undefined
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

/** What a module's own page says about it, wherever the page's file is. */
async function modulePage(id: string) {
  const folder = join(content, "docs/(modules)")
  const text = await readFile(join(folder, `${id}.mdx`), "utf8").catch(() =>
    readFile(join(folder, id, "index.mdx"), "utf8")
  )
  return z
    .object({ title: z.string(), description: z.string() })
    .parse(frontmatter(text).data)
}

const modules = [auth, organizations, billing, admin] as Module[]

await rm(output, { recursive: true, force: true })
for (const module of modules) {
  for (const { name, text } of operationTables(module))
    await write(`${module.id}/${name}`, text)
  const permissions = permissionTable(module)
  if (permissions) await write(`${module.id}/permissions`, permissions)
  const events = eventTable(module)
  if (events) await write(`${module.id}/events`, events)
  const errors = errorTable(module)
  if (errors) await write(`${module.id}/errors`, errors)
}
await write(
  "billing/stripe-events",
  `\`\`\`txt title="Events"\n${stripeEvents.join("\n")}\n\`\`\``
)
await writeFile(
  join(output, "modules.json"),
  JSON.stringify(modules.map(facts), null, 2) + "\n"
)
// Vercel clones ten commits and leaves no remote to fetch the others from.
const remote = process.env.VERCEL ? `${githubUrl}.git` : undefined
await writeFile(
  join(output, "dates.json"),
  JSON.stringify(pageDates(join(output, "../docs"), remote), null, 2) + "\n"
)
for (const [name, definition] of Object.entries({
  auth: authEnv,
  billing: billingEnv,
  server: fastifyEnv,
  sqlite: sqliteEnv,
  postgres: postgresEnv,
  redis: redisEnv,
  upstash: upstashEnv,
  database: databaseEnv,
}))
  await write(`environment/${name}`, envTable(definition as EnvDefinition))

const code = (value: string) => "`" + value + "`"

// Ask Commander for usage, arguments and flags without invoking an action.
const { program } = createProgram([], "docs")
async function commandHelp(command: typeof program, names: string[]) {
  const help = command.createHelp()
  const args = command.registeredArguments.map((arg) => [
    code(arg.name()),
    arg.required ? "Yes" : "No",
    cell(arg.description),
  ])
  const flags = help
    .visibleOptions(command)
    .map((option) => [code(option.flags), cell(option.description)])
  const sections = [
    "```text\ndef9 " + names.join(" ") + " " + command.usage() + "\n```",
  ]
  if (args.length)
    sections.push(table(["Argument", "Required", "Description"], args))
  if (flags.length) sections.push(table(["Option", "Description"], flags))
  await write("navigation/cli-" + names.join("-"), sections.join("\n\n"))
  for (const sub of command.commands)
    await commandHelp(sub, [...names, sub.name()])
}
for (const cmd of program.commands) await commandHelp(cmd, [cmd.name()])

// These are the public entry points. Only their named exports belong in the index.
for (const [page, path] of Object.entries({
  "core-api": "index",
  "server-api": "server/index",
  "migration-api": "migrations",
  adapters: "adapters",
})) {
  const file = join(
    import.meta.dirname,
    "../../../packages/def9/src",
    path + ".ts"
  )
  const source = ts.createSourceFile(
    file,
    await readFile(file, "utf8"),
    ts.ScriptTarget.Latest
  )
  const rows: string[][] = []
  for (const statement of source.statements) {
    if (!ts.isExportDeclaration(statement)) continue
    const clause = statement.exportClause
    if (!clause || !ts.isNamedExports(clause))
      throw new Error("Expected named exports in " + file)
    for (const item of clause.elements)
      rows.push([
        code(item.name.text),
        statement.isTypeOnly || item.isTypeOnly ? "Type" : "Value",
      ])
  }
  rows.sort(([a], [b]) => a.localeCompare(b))
  await write("navigation/" + page, table(["Export", "Kind"], rows))
}

/** What a package.json says, once it has what the directory needs. */
function manifestOf<T>(schema: z.ZodType<T>, manifest: { name: string }): T {
  const { data, error } = schema.safeParse(manifest)
  if (error)
    throw new Error(
      `Fix the package.json of ${manifest.name}:\n${z.prettifyError(error)}`
    )
  return data
}

// The directory has every module and adapter that Def9 publishes.
const published = await Promise.all(
  packages
    .filter(({ cwd }) => dirname(cwd).endsWith("modules"))
    .map(async ({ manifest }) => {
      const module = [...modules, planLimits as Module].find(
        ({ id }) => manifest.name === `@def9/${id}`
      )
      if (!module) throw new Error(`Add ${manifest.name} to the directory`)
      const { category } = manifestOf(manifestSchema, manifest).def9
      return { module, page: await modulePage(module.id), category }
    })
)
const adapters = packages
  .filter(({ cwd }) => /[/\\](frameworks|databases|stores)$/.test(dirname(cwd)))
  .map(({ manifest }) =>
    manifestOf(adapterSchema, {
      ...manifest,
      // npm shows it without a period.
      description: `${manifest.description}.`,
    })
  )
const { packages: listed, ...directory } = directoryCards(
  published,
  JSON.parse(await readFile(join(content, "directory.json"), "utf8")),
  adapters
)
for (const [name, text] of Object.entries(directory))
  await write(`directory/${name}`, text)
await writeFile(
  join(output, "directory/packages.json"),
  JSON.stringify(listed, null, 2) + "\n"
)
await writeFile(
  join(output, "directory/downloads.json"),
  JSON.stringify(await countDownloads(listed.map((entry) => entry.package)))
)
await write(
  "directory/example",
  [
    '```json title="apps/docs/content/directory.json"',
    // One short list reads better on one line.
    JSON.stringify([exampleListing], null, 2).replace(
      /\[\s+("[^"]+")\s+\]/,
      "[$1]"
    ),
    "```",
  ].join("\n")
)
await write(
  "directory/fields",
  table(
    ["Field", "Required", "What goes in it"],
    Object.entries(listingSchema.shape).map(([name, field]) => [
      code(name),
      field.safeParse(undefined).success ? "No" : "Yes",
      cell(field.description ?? ""),
    ])
  )
)

// The packages that have a release, described by their own manifests.
await write(
  "navigation/packages",
  table(
    ["Package", "What it does"],
    packages
      .toSorted((a, b) => a.manifest.name.localeCompare(b.manifest.name))
      .map(({ manifest }) => [
        `[${code(manifest.name)}](https://www.npmjs.com/package/${manifest.name})`,
        cell(manifest.description),
      ])
  )
)

const fields = Object.entries(appConfigSchema.shape).map(([name, schema]) => {
  const description =
    schema.description ??
    ("unwrap" in schema ? schema.unwrap().description : undefined)
  if (!description) throw new Error("Describe the app setting " + name)
  return [
    code(name),
    schema.safeParse(undefined).success ? "No" : "Yes",
    cell(description),
  ]
})
await write(
  "navigation/configuration",
  table(["Field", "Required", "Description"], fields)
)

const uiPackage = packages.find(({ manifest }) => manifest.name === "@def9/ui")!
await write(
  "ui/registry",
  await buildRegistry(
    uiPackage.manifest.version,
    join(import.meta.dirname, "../public/r")
  )
)
