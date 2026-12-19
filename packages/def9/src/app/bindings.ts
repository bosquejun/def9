import { z } from "zod"

import {
  extensionPointName,
  isExtensionPoint,
  type ExtensionImplementation,
  type ExtensionPoint,
} from "../contract/extensions.ts"
import type { Module } from "../contract/module.ts"

/** The app's implementation of one module's extension point. */
export type Binding<Point extends ExtensionPoint = ExtensionPoint> = Readonly<{
  kind: "binding"
  extension: Point
  implementation: ExtensionImplementation<Point>
}>

const bindArgumentsSchema = z.strictObject({
  extension: z.custom<ExtensionPoint>(
    isExtensionPoint,
    "Expected an extension point from a module's contract, such as auth.contract.extensionPoints.sendEmail"
  ),
  implementation: z.custom<(...args: never[]) => unknown>(
    (value) => typeof value === "function",
    "Expected a function that implements the extension point"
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
  .describe("Fills a module's extension point with the app's implementation.")

/**
 * Fills a module's extension point. The implementation is awaited, receives
 * the calling operation's `api` and `logger`, and its result is checked
 * against the extension point's output schema.
 */
export function bind<Point extends ExtensionPoint>(
  extension: Point,
  implementation: ExtensionImplementation<NoInfer<Point>>
): Binding<Point> {
  bindArgumentsSchema.parse({ extension, implementation })
  return Object.freeze({
    kind: "binding",
    extension,
    implementation,
  }) as Binding<Point>
}

/** The installed module that declares an extension point, and its name there. */
export function findExtensionOwner(
  modules: readonly Module[],
  point: ExtensionPoint
) {
  for (const module of modules) {
    const name = extensionPointName(module.contract.extensionPoints, point)
    if (name) return { module, name }
  }
  return undefined
}

/** Problems with the app's bindings: unknown extension points and repeats. */
export function bindingIssues(
  modules: readonly Module[],
  bindings: readonly Binding[]
) {
  const issues: { index: number; message: string }[] = []
  const seen = new Set<ExtensionPoint>()
  for (const [index, { extension }] of bindings.entries()) {
    const owner = findExtensionOwner(modules, extension)
    if (!owner) {
      issues.push({
        index,
        message:
          "This binding fills an extension point of a module that isn't installed. Add the module to modules, or remove the binding.",
      })
      continue
    }
    if (seen.has(extension)) {
      issues.push({
        index,
        message: `Extension point ${owner.module.id}.${owner.name} has more than one binding. Keep one.`,
      })
    }
    seen.add(extension)
  }
  return issues
}
