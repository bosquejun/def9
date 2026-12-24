import { existsSync } from "node:fs"
import { z } from "zod"

import { readBuildScript, startProjectBuild } from "../build.ts"
import { requireMatchingVersions } from "../versions.ts"
import { requireHandlers, startAppScript } from "./app-script.ts"

// Only public contract metadata crosses the process boundary. An installed
// module can contain credentials in its options and provider configuration.
const reportSchema = z.object({
  version: z.literal(1),
  modules: z.array(
    z.object({
      id: z.string(),
      admin: z.boolean(),
      migrations: z.boolean(),
      needs: z.array(z.string()),
      adds: z.array(
        z.object({
          name: z.string(),
          kind: z.string(),
          target: z.string(),
          enabled: z.boolean(),
        })
      ),
      operations: z.array(
        z.object({
          name: z.string(),
          feature: z.string().optional(),
          description: z.string().optional(),
          kind: z.enum(["query", "mutation"]),
          auth: z.string(),
          tenant: z.enum(["required", "optional"]).optional(),
          paginated: z.boolean(),
        })
      ),
    })
  ),
})

const inspectScript = (mode: "check" | "describe") => `
const { defineConfig } = await import("@def9/core")
const { listOperations } = await import("@def9/core/adapters")
const modules = defineConfig(config).modules.map(entry => {
  const module = entry.module ?? entry
  const listing = listOperations(module.id, module.contract)
  const operations = listing.operationNames.map(name => {
    const op = listing.operationDefinition(name)
    return {
      name,
      feature: listing.operationFeature(name),
      description: op.description,
      kind: "method" in op ? "mutation" : "query",
      auth: typeof op.auth === "string" ? op.auth : module.id + ":" + op.auth.name,
      tenant: op.tenant,
      paginated: op.paginate === true,
    }
  })
  const adds = Object.entries(module.adds ?? {}).map(([name, addition]) => ({
    name,
    kind: addition.kind,
    target: addition.module.id + "." + addition.operation,
    enabled: entry.adds?.[name] !== false,
  }))
  return {
    id: module.id,
    admin: !!module.admin,
    migrations: entry.migrations !== "app" && !!module.migrations,
    needs: (module.needs ?? []).map(({ id }) => id),
    adds,
    operations,
  }
})
${mode === "check" ? requireHandlers() : ""}
process.send({version: 1, modules})
`

/** Compile fresh source, then inspect contracts, and handlers for `check`, without starting any providers. */
export async function inspect(mode: "check" | "describe", version: string) {
  const script = await readBuildScript()
  if (mode === "check") await requireMatchingVersions(version)
  if (script !== "build:source") {
    throw new Error(
      "Define build:source in package.json to compile the app before inspection."
    )
  }
  const onOutput = (_channel: string, chunk: Buffer) => {
    process.stderr.write(chunk)
  }
  const build = await startProjectBuild(script, { onOutput }).exited
  if (build.code !== 0) {
    process.exitCode = build.code ?? 1
    return
  }
  if (!existsSync("dist/def9.config.js")) {
    throw new Error("Expected build:source to produce dist/def9.config.js.")
  }
  let report: unknown
  const { code } = await startAppScript(inspectScript(mode), [], {
    onOutput,
    onMessage(message) {
      report = message
    },
  }).exited
  if (code !== 0) {
    process.exitCode = code ?? 1
    return
  }
  const result = reportSchema.parse(report)
  if (mode === "describe") {
    process.stdout.write(JSON.stringify(result, null, 2) + "\n")
  } else {
    const count = result.modules.reduce(
      (sum, module) => sum + module.operations.length,
      0
    )
    console.log(
      `Configuration valid (${result.modules.length} modules, ${count} operations).`
    )
  }
}
