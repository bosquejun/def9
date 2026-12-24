import { statSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { z } from "zod"

import { enabledAdditions } from "../app/additions.ts"
import { unwrapModule, type AppConfig } from "../app/config.ts"
import { listOperations } from "../contract/listing.ts"
import type { Module } from "../contract/module.ts"
import type { JobDefinition } from "../jobs/definition.ts"
import { parseAdditionHandlers } from "./additions.ts"
import { parseHandlers } from "./handlers.ts"

/** Imports the code that default-exports a module's handlers. */
export type HandlerSource = () => Promise<unknown>

function findAppHandlerFile(appRoot: string, module: Module) {
  const path = resolve(
    appRoot,
    "dist",
    "modules",
    module.id,
    "server",
    "handlers.js"
  )
  return statSync(path, { throwIfNoEntry: false })?.isFile() ? path : undefined
}

/**
 * Finds where each module's handlers come from: the module's own `server`
 * loader, or else the app's compiled `dist/modules/<id>/server/handlers.js`.
 */
export function findHandlerSources(
  appRoot: string,
  modules: readonly Module[]
) {
  const sources = new Map<Module, HandlerSource>()
  for (const module of modules) {
    if (module.server) {
      sources.set(module, module.server)
      continue
    }
    const path = findAppHandlerFile(appRoot, module)
    if (path) sources.set(module, () => import(pathToFileURL(path).href))
  }
  return sources
}

/** Loads a module's handlers and checks that they implement this module instance. */
export async function loadModuleHandlers(module: Module, load: HandlerSource) {
  const registrationSchema = z
    .object({
      module: z.custom<Module>(
        (value) => value === module,
        `Expected handlers for module ${module.id}`
      ),
      handlers: z
        .unknown()
        .nonoptional()
        .describe(
          "Handler map validated against the module contract during registration."
        ),
      jobs: z
        .custom<Record<string, JobDefinition>>()
        .optional()
        .describe("The module's jobs, also validated during registration."),
      extensions: z
        .unknown()
        .optional()
        .describe(
          "The module's defaults for its extension points, also validated during registration."
        ),
      adds: z
        .unknown()
        .optional()
        .describe(
          "The code for what the module adds to others, also validated during registration."
        ),
    })
    .describe("Default export of a module's server handler code.")
  try {
    const loaded = z
      .object({ default: z.unknown() })
      .describe("Module namespace of the handler code.")
      .parse(await load())
    return registrationSchema.parse(loaded.default)
  } catch (error) {
    throw new Error(`Failed to load handlers for ${module.id}`, {
      cause: error,
    })
  }
}

/**
 * Lists the operations that no handler implements, such as `waitlist.list`,
 * and the additions without code, such as `plan-limits.adds.memberLimit`. It
 * loads handlers the way startup does, without starting the app, and never
 * runs a `setup` hook. A module that only a hook or a custom server entry can
 * supply handlers for is left to startup.
 */
export async function findMissingHandlers(
  config: AppConfig,
  options: {
    /** Whether the app has its own server entry, which can pass handlers to `createApp()`. */
    customEntry?: boolean
  } = {}
) {
  const missing: string[] = []
  for (const entry of config.modules) {
    // The hook's handlers replace the module's loader.
    if ("module" in entry && entry.setup) continue
    const module = unwrapModule(entry)
    const load = findHandlerSources(process.cwd(), [module]).get(module)
    if (!load && (config.setup || options.customEntry)) continue
    const loaded = load ? await loadModuleHandlers(module, load) : undefined
    const handlers = loaded ? parseHandlers(module, loaded.handlers) : []
    // A resource's one entry implements all of its operations, such as items.list.
    const implemented = new Set(handlers.map(([name]) => name))
    for (const name of listOperations(module.id, module.contract)
      .operationNames) {
      if (!implemented.has(name.split(".")[0]!))
        missing.push(`${module.id}.${name}`)
    }
    const adds = parseAdditionHandlers(module, loaded?.adds)
    for (const [name] of enabledAdditions(entry)) {
      if (!Object.hasOwn(adds, name)) missing.push(`${module.id}.adds.${name}`)
    }
  }
  return missing
}
