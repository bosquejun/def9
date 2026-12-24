import type { Binding } from "../app/bindings.ts"
import type { HandlerRegistration } from "../app/providers.ts"
import {
  GapFailedError,
  type Gap,
  type GapContext,
  type GapImplementation,
} from "../contract/gaps.ts"
import type { Module } from "../contract/module.ts"
import { parseGapDefaults } from "./handlers.ts"

type Implementation = GapImplementation<Gap>

export type ResolvedGap = Readonly<{
  /** The full name, such as `billing.resolveCustomer`. */
  name: string
  implementation: Implementation
}>

/**
 * Picks what fills each of a module's gaps: the app's binding, else the
 * module's default. A gap with neither stops startup.
 */
export function resolveGaps(
  module: Module,
  groups: readonly HandlerRegistration[],
  bindings: readonly Binding[] = []
) {
  const defaults = new Map<string, Implementation>()
  for (const group of groups) {
    for (const [name, implementation] of Object.entries(
      parseGapDefaults(module, group.gaps)
    )) {
      if (defaults.has(name)) {
        throw new Error(`Gap ${module.id}.${name} has more than one default`)
      }
      defaults.set(name, implementation as Implementation)
    }
  }
  const resolved = new Map<Gap, ResolvedGap>()
  for (const [name, gap] of Object.entries(module.contract.gaps ?? {})) {
    const binding = bindings.find((candidate) => candidate.gap === gap)
    const implementation =
      (binding?.implementation as Implementation | undefined) ??
      defaults.get(name)
    if (!implementation) {
      throw new Error(
        `Gap ${module.id}.${name} has no binding and no default. Fill it in defineConfig({ bindings: [bind(${module.id}.contract.gaps.${name}, ...)] }).`
      )
    }
    resolved.set(gap, { name: `${module.id}.${name}`, implementation })
  }
  return resolved
}

/** Runs what fills one gap, validating what goes in and what comes back. */
export async function callGap(
  gap: Gap,
  { name, implementation }: ResolvedGap,
  input: unknown,
  context: GapContext
) {
  // Bad input is a bug in the module, not in the binding.
  const parsed = await gap.input.parseAsync(input)
  let output: unknown
  try {
    output = await implementation(parsed, context)
  } catch (failure) {
    throw new GapFailedError(name, failure)
  }
  const result = await gap.output.safeParseAsync(output)
  if (!result.success) throw new GapFailedError(name, result.error)
  return result.data
}
