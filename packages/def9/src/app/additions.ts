import type { Addition, ModuleReference } from "../contract/additions.ts"
import type { Module } from "../contract/module.ts"
import { flattenOperations } from "../contract/resource.ts"
import type { ServerModule } from "./config.ts"

type Entry = Module | ServerModule

const moduleOf = (entry: Entry) => ("module" in entry ? entry.module : entry)

/** What an installed module adds to others, without the additions the app turned off. */
export function enabledAdditions(
  entry: Entry
): (readonly [name: string, addition: Addition])[] {
  const additions = Object.entries(moduleOf(entry).adds ?? {})
  const off = "module" in entry ? entry.adds : undefined
  return off
    ? additions.filter(([name]) => !Object.hasOwn(off, name))
    : additions
}

/** The name an app usually imports a module by: `plan-limits` is `planLimits`. */
const callName = (id: string) =>
  id.replace(/[-_]+([A-Za-z0-9])/g, (_, next: string) => next.toUpperCase())

/** Whether an imported module is the installed one, another copy of it, or not installed. */
function presence(
  module: ModuleReference,
  installed: readonly ModuleReference[]
) {
  if (installed.includes(module)) return "installed"
  return installed.some(({ id }) => id === module.id) ? "copy" : "missing"
}

/** Why code can't call a module that isn't in the app, or is only there as another copy. */
export function unreachableModule(
  module: ModuleReference,
  installed: readonly ModuleReference[]
) {
  return presence(module, installed) === "copy"
    ? `The app has two copies of module ${module.id}: the one in its config, and the one this code imports. Keep one, such as by installing a single version of its package.`
    : `Module ${module.id} is missing from the app config`
}

/** Problems with what modules add to and need, each with its path in the config's modules. */
export function additionIssues(entries: readonly Entry[]) {
  const installed = entries.map(moduleOf)
  const issues: { path: (string | number)[]; message: string }[] = []

  for (const [index, entry] of entries.entries()) {
    const { id, adds = {}, needs = [] } = moduleOf(entry)

    for (const name of Object.keys(("module" in entry && entry.adds) || {})) {
      if (Object.hasOwn(adds, name)) continue
      issues.push({
        path: [index, "adds", name],
        message: `Module ${id} has no addition named ${name} to turn off.`,
      })
    }

    for (const [name, addition] of enabledAdditions(entry)) {
      const { module: target, operation } = addition
      const path = [index, "adds", name]
      const orTurnOff = `or turn the addition off with { ...${callName(id)}(), adds: { ${name}: false } }.`
      const found = presence(target, installed)
      if (found !== "installed") {
        issues.push({
          path,
          message:
            found === "copy"
              ? `Module ${id} adds ${name} to another copy of module ${target.id} than the one installed. Keep one copy, such as by installing a single version of its package, ${orTurnOff}`
              : `Module ${id} adds ${name} to module ${target.id}, which isn't installed. Add ${target.id} to modules, ${orTurnOff}`,
        })
        continue
      }
      const operations = flattenOperations(target.contract.operations)
      if (operations.some(([candidate]) => candidate === operation)) continue
      issues.push({
        path,
        message: `Module ${id} adds ${name} before ${target.id}.${operation}, but module ${target.id} has no such operation. Install versions that fit together, ${orTurnOff}`,
      })
    }

    for (const [position, needed] of needs.entries()) {
      const found = presence(needed, installed)
      if (found === "installed") continue
      issues.push({
        path: [index, "module", "needs", position],
        message:
          found === "copy"
            ? `Module ${id} needs another copy of module ${needed.id} than the one installed. Keep one copy, such as by installing a single version of its package.`
            : `Module ${id} needs module ${needed.id}, which isn't installed. Add ${needed.id} to modules.`,
      })
    }
  }
  return issues
}

/**
 * Puts each module after the ones it adds to, and otherwise keeps the config's
 * order. An addition the app turned off counts too, because the module still
 * has its tables. A module can only name modules that were defined before it,
 * so they never form a circle.
 */
export function targetsFirst(entries: readonly Entry[]) {
  const ordered = new Set<Entry>()
  function place(entry: Entry) {
    for (const { module } of Object.values(moduleOf(entry).adds ?? {})) {
      const target = entries.find((candidate) => moduleOf(candidate) === module)
      if (target && !ordered.has(target)) place(target)
    }
    ordered.add(entry)
  }
  for (const entry of entries) place(entry)
  return [...ordered]
}
