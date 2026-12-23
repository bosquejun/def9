import type {
  DatabaseConnection,
  HandlerRegistration,
} from "../app/providers.ts"
import type { Module } from "../contract/module.ts"
import { internalsOf } from "./api.ts"
import {
  buildModuleRunner,
  type ModuleRunner,
  type RunnerParts,
} from "./runner.ts"

/** What the runners of one app share, and what differs by module. */
export type AppParts = Omit<
  RunnerParts,
  "getDatabase" | "options" | "getRunners"
> & {
  getDatabase: (module: Module) => DatabaseConnection | undefined
  getOptions: (module: Module) => unknown
}

/** Builds the runner of every installed module, with the handlers registered for it. */
export function assembleModules(
  configuredModules: readonly Module[],
  groups: readonly HandlerRegistration[],
  { getDatabase, getOptions, ...parts }: AppParts
) {
  const registrations = new Map<Module, HandlerRegistration[]>()
  for (const module of configuredModules) {
    registrations.set(module, [])
  }

  for (const group of groups) {
    const moduleGroups = registrations.get(group.module)
    if (!moduleGroups) {
      throw new Error(
        `Module ${group.module.id} is missing from the app config`
      )
    }
    moduleGroups.push(group)
  }

  const runners: readonly ModuleRunner[] = Object.freeze(
    Array.from(registrations, ([module, moduleGroups]) =>
      buildModuleRunner(module, moduleGroups, {
        ...parts,
        getDatabase: () => getDatabase(module),
        options: getOptions(module),
        getRunners: () => runners,
      })
    )
  )
  return runners
}

/** The module-lifetime service scope of a runner that assembleModules built. */
export function moduleServices(runner: object) {
  return internalsOf(runner).services
}

/** The jobs every runner registered. */
export function registeredJobs(runners: readonly object[]) {
  return runners.flatMap((runner) => internalsOf(runner).jobs)
}
