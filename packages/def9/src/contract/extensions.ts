import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import type { UseApi } from "../server/api.ts"

const extensionDefinitionSchema = z
  .strictObject({
    input: z
      .instanceof(z.ZodType)
      .describe("Zod schema for what the module passes to the binding."),
    output: z
      .instanceof(z.ZodType)
      .describe(
        "Zod schema for what the binding returns. Def9 validates the result before the module sees it."
      ),
    description: z
      .string()
      .min(1)
      .optional()
      .describe("What the module needs from the app, for people and agents."),
  })
  .describe(
    "A gap a module can't fill alone, such as sending email. The app fills it with bind()."
  )

/** A gap in a module that the app fills with `bind()`. */
export type ExtensionPoint<
  Input extends z.ZodType = z.ZodType,
  Output extends z.ZodType = z.ZodType,
> = Readonly<{
  kind: "extension"
  input: Input
  output: Output
  description?: string
}>

/** Whether a value came from `extension()`. */
export function isExtensionPoint(value: unknown): value is ExtensionPoint {
  return (
    typeof value === "object" &&
    value !== null &&
    Reflect.get(value, "kind") === "extension" &&
    Reflect.get(value, "input") instanceof z.ZodType &&
    Reflect.get(value, "output") instanceof z.ZodType
  )
}

/**
 * Declares an extension point in a contract: something the module asks the
 * app for, such as sending an email. Services call it with `use()`, and the
 * app fills it with `bind()` or leaves the module's default in place.
 */
export function extension<
  const Input extends z.ZodType,
  const Output extends z.ZodType,
>(definition: { input: Input; output: Output; description?: string }) {
  const parsed = extensionDefinitionSchema.parse(definition)
  return Object.freeze({
    kind: "extension",
    ...parsed,
  }) as ExtensionPoint<Input, Output>
}

export const extensionPointsSchema = z
  .record(
    z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/),
    z.custom<ExtensionPoint>(isExtensionPoint, "Expected an extension()")
  )
  .describe(
    "Extension points from extension(), keyed by name. The app fills each with bind(), or the module's default runs."
  )

/** What a binding, or a module's default, receives besides the input. */
export type ExtensionContext = {
  /** Calls installed modules as the actor of the operation that called the extension point. */
  api: UseApi
  /** Logger scoped to the calling operation. */
  logger: Logger
}

/** The app's or the module's implementation of an extension point. */
export type ExtensionImplementation<Point extends ExtensionPoint> = (
  input: z.output<Point["input"]>,
  context: ExtensionContext
) => Promise<z.input<Point["output"]>>

/** Calls an extension point from a service, with input and output validated. */
export type CallExtension<Point extends ExtensionPoint> = (
  input: z.input<Point["input"]>
) => Promise<z.output<Point["output"]>>

/** The extension points a module's contract declares. */
export type ContractExtensionPoints<Definition> = Definition extends {
  contract: { extensionPoints?: infer Points }
}
  ? NonNullable<Points>
  : {}

/** Defaults a module's server code supplies, keyed by extension point name. */
export type ExtensionDefaults<Definition> = {
  [
    Name in keyof ContractExtensionPoints<Definition>
  ]?: ContractExtensionPoints<Definition>[Name] extends infer Point extends
    ExtensionPoint
    ? ExtensionImplementation<Point>
    : never
}

/** Finds the name of an extension point in a contract, by identity. */
export function extensionPointName(
  points: Readonly<Record<string, ExtensionPoint>> | undefined,
  point: ExtensionPoint
) {
  for (const [name, candidate] of Object.entries(points ?? {})) {
    if (candidate === point) return name
  }
  return undefined
}

/** A binding or a module's default threw, or returned something its output schema refused. */
export class ExtensionFailedError extends Error {
  constructor(
    /** The extension point's full name, such as `auth.sendEmail`. */
    readonly extension: string,
    cause: unknown
  ) {
    super(`Extension point ${extension} failed`, { cause })
    this.name = "ExtensionFailedError"
  }
}
