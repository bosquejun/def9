import { z } from "zod"

import type { paginationMetaSchema } from "../data/pagination.ts"
import {
  Def9Error,
  type builtInOperationErrors,
  type ReservedErrorCode,
} from "./errors.ts"
import type { Contract } from "./contract.ts"
import type { Operation } from "./operations.ts"

/** Metadata of a paginated result. Every other operation's `meta` is `null`. */
export type PageMeta = {
  readonly pagination: z.output<typeof paginationMetaSchema>
}

export type OperationMeta<Definition extends Operation> = Definition extends {
  paginate: true
}
  ? PageMeta
  : null

/** An operation's input, which may be left out when every field is optional. */
export type InputArguments<Definition extends Operation> =
  {} extends z.input<Definition["input"]>
    ? [input?: z.input<Definition["input"]>]
    : [input: z.input<Definition["input"]>]

/** Details of `VALIDATION_FAILED`: what is wrong with each field. */
export type ValidationDetails = {
  issues: { code: string; path: (string | number)[]; message: string }[]
}

/** Details of `GAP_FAILED`: which gap it was. */
export type GapDetails = {
  /** The gap's full name, such as `billing.resolveCustomer`. */
  gap: string
}

/** Details of `EXTENSION_REFUSED` and `EXTENSION_FAILED`: which extension it was. */
export type ExtensionDetails = {
  /** The addition's full name, such as `plan-limits.memberLimit`. */
  extension: string
}

type DefinitionDetails<Definition> = Definition extends {
  details: infer Details extends z.ZodType
}
  ? z.output<Details>
  : undefined

type DeclaredCodes<Definition> = Definition extends {
  errors: readonly (infer Code extends string)[]
}
  ? Code
  : never

type FrameworkDetails = {
  [Code in ReservedErrorCode]: Code extends "VALIDATION_FAILED"
    ? ValidationDetails
    : Code extends "GAP_FAILED"
      ? GapDetails
      : Code extends "EXTENSION_REFUSED" | "EXTENSION_FAILED"
        ? ExtensionDetails
        : Code extends keyof typeof builtInOperationErrors
          ? DefinitionDetails<(typeof builtInOperationErrors)[Code]>
          : unknown
}

/** Every code a call can fail with, and the type of its details. */
export type OperationErrors<
  Definition extends Operation,
  Errors,
> = FrameworkDetails & {
  [
    Code in Exclude<DeclaredCodes<Definition>, ReservedErrorCode>
  ]: Code extends keyof Errors ? DefinitionDetails<Errors[Code]> : never
}

/** A callable operation, which `isError()` uses to type its failures. */
export interface OperationReference<Errors = unknown> {
  /** The operation's full name, such as `feedback.submitVote`. */
  readonly operation: string
  /** Carries the error types. It has no value at runtime. */
  readonly "~errors"?: Errors
}

/** The errors a contract defines, or none. */
export type ContractErrors<Definition extends Pick<Contract, "errors">> =
  Definition extends { errors: infer Errors extends object } ? Errors : {}

/**
 * Whether a call to the operation failed with this code. Narrows the error, so
 * its details have the type the contract gives them.
 * @param error The caught value.
 * @param operation The operation that was called, such as `api.feedback.submitVote`.
 * @param code A code the operation declares, or one that Def9 reserves.
 */
export function isError<
  Errors extends object,
  const Code extends Extract<keyof Errors, string>,
>(
  error: unknown,
  operation: OperationReference<Errors>,
  code: Code
): error is Def9Error & {
  readonly code: Code
  readonly details: Errors[Code]
} {
  return (
    error instanceof Def9Error &&
    error.operation === operation.operation &&
    error.code === code
  )
}
