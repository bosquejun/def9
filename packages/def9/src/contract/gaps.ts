import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import type { UseApi } from "../server/api.ts"

const gapDefinitionSchema = z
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
export type Gap<
  Input extends z.ZodType = z.ZodType,
  Output extends z.ZodType = z.ZodType,
> = Readonly<{
  kind: "gap"
  input: Input
  output: Output
  description?: string
}>

/** Whether a value came from `gap()`. */
export function isGap(value: unknown): value is Gap {
  return (
    typeof value === "object" &&
    value !== null &&
    Reflect.get(value, "kind") === "gap" &&
    Reflect.get(value, "input") instanceof z.ZodType &&
    Reflect.get(value, "output") instanceof z.ZodType
  )
}

/**
 * Declares a gap in a contract: something the module asks the app for, such
 * as sending an email. Services call it with `use()`, and the app fills it
 * with `bind()` or leaves the module's default in place.
 */
export function gap<
  const Input extends z.ZodType,
  const Output extends z.ZodType,
>(definition: { input: Input; output: Output; description?: string }) {
  const parsed = gapDefinitionSchema.parse(definition)
  return Object.freeze({ kind: "gap", ...parsed }) as Gap<Input, Output>
}

export const gapsSchema = z
  .record(
    z.string().regex(/^[A-Za-z][A-Za-z0-9]*$/),
    z.custom<Gap>(isGap, "Expected a gap()")
  )
  .describe(
    "Gaps from gap(), keyed by name. The app fills each with bind(), or the module's default runs."
  )

/** What a binding, or a module's default, receives besides the input. */
export type GapContext = {
  /** Calls installed modules as the actor of the operation that called the gap. */
  api: UseApi
  /** Logger scoped to the calling operation. */
  logger: Logger
}

/** The function that fills a gap, from the app or the module's own default. */
export type GapImplementation<Declared extends Gap> = (
  input: z.output<Declared["input"]>,
  context: GapContext
) => Promise<z.input<Declared["output"]>>

/** Calls a gap from a service, with input and output validated. */
export type CallGap<Declared extends Gap> = (
  input: z.input<Declared["input"]>
) => Promise<z.output<Declared["output"]>>

/** The gaps a module's contract declares. */
export type ContractGaps<Definition> = Definition extends {
  contract: { gaps?: infer Gaps }
}
  ? NonNullable<Gaps>
  : {}

/** Defaults a module's server code supplies, keyed by gap name. */
export type GapDefaults<Definition> = {
  [
    Name in keyof ContractGaps<Definition>
  ]?: ContractGaps<Definition>[Name] extends infer Declared extends Gap
    ? GapImplementation<Declared>
    : never
}

/** Finds the name of a gap in a contract, by identity. */
export function gapName(
  gaps: Readonly<Record<string, Gap>> | undefined,
  gap: Gap
) {
  for (const [name, candidate] of Object.entries(gaps ?? {})) {
    if (candidate === gap) return name
  }
  return undefined
}

/** A binding or a module's default threw, or returned something its output schema refused. */
export class GapFailedError extends Error {
  constructor(
    /** The gap's full name, such as `billing.resolveCustomer`. */
    readonly gap: string,
    cause: unknown
  ) {
    super(`Gap ${gap} failed`, { cause })
    this.name = "GapFailedError"
  }
}
