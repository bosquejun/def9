import type { Binding } from "../app/bindings.ts"
import type { HandlerRegistration } from "../app/providers.ts"
import {
  ExtensionFailedError,
  type ExtensionContext,
  type ExtensionImplementation,
  type ExtensionPoint,
} from "../contract/extensions.ts"
import type { Module } from "../contract/module.ts"
import { parseExtensionDefaults } from "./handlers.ts"

type Implementation = ExtensionImplementation<ExtensionPoint>

export type ResolvedExtension = Readonly<{
  /** The full name, such as `auth.sendEmail`. */
  name: string
  implementation: Implementation
}>

/**
 * Picks the implementation of each of a module's extension points: the app's
 * binding, else the module's default. One with neither stops startup.
 */
export function resolveExtensions(
  module: Module,
  groups: readonly HandlerRegistration[],
  bindings: readonly Binding[] = []
) {
  const defaults = new Map<string, Implementation>()
  for (const group of groups) {
    for (const [name, implementation] of Object.entries(
      parseExtensionDefaults(module, group.extensions)
    )) {
      if (defaults.has(name)) {
        throw new Error(
          `Extension point ${module.id}.${name} has more than one default`
        )
      }
      defaults.set(name, implementation as Implementation)
    }
  }
  const resolved = new Map<ExtensionPoint, ResolvedExtension>()
  for (const [name, point] of Object.entries(
    module.contract.extensionPoints ?? {}
  )) {
    const binding = bindings.find(({ extension }) => extension === point)
    const implementation =
      (binding?.implementation as Implementation | undefined) ??
      defaults.get(name)
    if (!implementation) {
      throw new Error(
        `Extension point ${module.id}.${name} has no binding and no default. Fill it in defineConfig({ bindings: [bind(${module.id}.contract.extensionPoints.${name}, ...)] }).`
      )
    }
    resolved.set(point, { name: `${module.id}.${name}`, implementation })
  }
  return resolved
}

/** Calls one extension point, validating what goes in and what comes back. */
export async function callExtension(
  point: ExtensionPoint,
  { name, implementation }: ResolvedExtension,
  input: unknown,
  context: ExtensionContext
) {
  // Bad input is a bug in the module, not in the binding.
  const parsed = await point.input.parseAsync(input)
  let output: unknown
  try {
    output = await implementation(parsed, context)
  } catch (failure) {
    throw new ExtensionFailedError(name, failure)
  }
  const result = await point.output.safeParseAsync(output)
  if (!result.success) throw new ExtensionFailedError(name, result.error)
  return result.data
}
