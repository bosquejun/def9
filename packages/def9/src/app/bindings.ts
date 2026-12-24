import { z } from "zod"

import {
  gapName,
  isGap,
  type Gap,
  type GapImplementation,
} from "../contract/gaps.ts"
import type { Module } from "../contract/module.ts"

/** The app's implementation of one module's gap. */
export type Binding<Declared extends Gap = Gap> = Readonly<{
  kind: "binding"
  gap: Declared
  implementation: GapImplementation<Declared>
}>

const bindArgumentsSchema = z.strictObject({
  gap: z.custom<Gap>(
    isGap,
    "Expected a gap from a module's contract, such as billing.contract.gaps.resolveCustomer"
  ),
  implementation: z.custom<(...args: never[]) => unknown>(
    (value) => typeof value === "function",
    "Expected a function that fills the gap"
  ),
})

export const bindingSchema = z
  .custom<Binding>(
    (value) =>
      typeof value === "object" &&
      value !== null &&
      Reflect.get(value, "kind") === "binding",
    "Expected a binding from bind()"
  )
  .describe("Fills a module's gap with the app's implementation.")

/**
 * Fills a module's gap. The implementation is awaited, receives the calling
 * operation's `api` and `logger`, and its result is checked against the gap's
 * output schema.
 */
export function bind<Declared extends Gap>(
  gap: Declared,
  implementation: GapImplementation<NoInfer<Declared>>
): Binding<Declared> {
  bindArgumentsSchema.parse({ gap, implementation })
  return Object.freeze({
    kind: "binding",
    gap,
    implementation,
  }) as Binding<Declared>
}

/** The installed module that declares a gap, and its name there. */
export function findGapOwner(modules: readonly Module[], gap: Gap) {
  for (const module of modules) {
    const name = gapName(module.contract.gaps, gap)
    if (name) return { module, name }
  }
  return undefined
}

/** Problems with the app's bindings: unknown gaps and repeats. */
export function bindingIssues(
  modules: readonly Module[],
  bindings: readonly Binding[]
) {
  const issues: { index: number; message: string }[] = []
  const seen = new Set<Gap>()
  for (const [index, { gap }] of bindings.entries()) {
    const owner = findGapOwner(modules, gap)
    if (!owner) {
      issues.push({
        index,
        message:
          "This binding fills a gap in a module that isn't installed. Add the module to modules, or remove the binding.",
      })
      continue
    }
    if (seen.has(gap)) {
      issues.push({
        index,
        message: `Gap ${owner.module.id}.${owner.name} has more than one binding. Keep one.`,
      })
    }
    seen.add(gap)
  }
  return issues
}
