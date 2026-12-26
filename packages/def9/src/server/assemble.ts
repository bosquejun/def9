import { unreachableModule } from "../app/additions.ts"
import type {
  DatabaseConnection,
  HandlerRegistration,
} from "../app/providers.ts"
import type { Addition } from "../contract/additions.ts"
import type { Module } from "../contract/module.ts"
import { collectSteps } from "./additions.ts"
import { internalsOf } from "./api.ts"
import {
  buildModuleRunner,
  type ModuleRunner,
  type RunnerParts,
} from "./runner.ts"
import { tenantHasData } from "./tenant-data.ts"

/** What the runners of one app share, and what differs by module. */
export type AppParts = Omit<
  RunnerParts,
  "getDatabase" | "options" | "getRunners" | "getSteps" | "tenantHasData"
> & {
  getDatabase: (module: Module) => DatabaseConnection | undefined
  getOptions: (module: Module) => unknown
  /** What a module adds to others, without what the app turned off. */
  getAdditions: (module: Module) => readonly (readonly [string, Addition])[]
}

/** Builds the runner of every installed module, with the handlers registered for it. */
export function assembleModules(
  configuredModules: readonly Module[],
  groups: readonly HandlerRegistration[],
  { getDatabase, getOptions, getAdditions, ...parts }: AppParts
) {
  const registrations = new Map<Module, HandlerRegistration[]>()
  for (const module of configuredModules) {
    registrations.set(module, [])
  }

  for (const group of groups) {
    const moduleGroups = registrations.get(group.module)
    if (!moduleGroups) {
      throw new Error(unreachableModule(group.module, configuredModules))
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
        getSteps: (operation) => steps.get(operation),
        tenantHasData: (tenant) =>
          tenantHasData(tenant, configuredModules, getDatabase),
      })
    )
  )
  const steps = collectSteps(
    runners,
    (module) => registrations.get(module) ?? [],
    getAdditions
  )
  return runners
}

/** The module-lifetime service scope of a runner that assembleModules built. */
export function moduleServices(runner: object) {
  return internalsOf(runner).services.module
}

/** The jobs every runner registered. */
export function registeredJobs(runners: readonly object[]) {
  return runners.flatMap((runner) => internalsOf(runner).jobs)
}
