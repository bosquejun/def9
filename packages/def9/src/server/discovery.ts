import { statSync } from "node:fs"
import { resolve } from "node:path"
import { pathToFileURL } from "node:url"

import { z } from "zod"

import type { Module } from "../contract/module.ts"
import type { JobDefinition } from "../jobs/definition.ts"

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
