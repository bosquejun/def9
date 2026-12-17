import { z } from "zod"

export const errorCodeSchema = z
  .string()
  .regex(/^[A-Z][A-Z0-9]*(?:_[A-Z0-9]+)*$/)
const reservedErrorCodes = new Set([
  "VALIDATION_FAILED",
  "UNAUTHENTICATED",
  "FORBIDDEN",
  "NOT_FOUND",
  "ALREADY_EXISTS",
  "INVALID_REFERENCE",
  "IN_USE",
  "METHOD_NOT_ALLOWED",
  "INVALID_JSON",
  "UNSUPPORTED_MEDIA_TYPE",
  "RATE_LIMITED",
  "INVALID_REQUEST",
  "INVALID_URL",
  "PAYLOAD_TOO_LARGE",
  "URI_TOO_LONG",
  "ORIGIN_NOT_ALLOWED",
  "HOST_NOT_ALLOWED",
  "REQUEST_TIMEOUT",
  "HEADERS_TOO_LARGE",
  "UNAVAILABLE",
  "EXTENSION_FAILED",
  "INTERNAL",
])

const errorKindSchema = z.enum([
  "bad_request",
  "unauthenticated",
  "forbidden",
  "not_found",
  "conflict",
  "unprocessable_entity",
  "rate_limited",
  "unavailable",
])
export type ErrorKind = z.infer<typeof errorKindSchema>

const errorMessageSchema = z.string().refine((value) => value.trim().length > 0)

export const errorDefinitionSchema = z.strictObject({
  kind: errorKindSchema.describe("Semantic category of the application error."),
  message: errorMessageSchema.describe("Default public message for the error."),
  details: z
    .instanceof(z.ZodType)
    .optional()
    .describe("Zod schema for the details the service or handler supplies."),
})
export type ErrorDefinition = z.infer<typeof errorDefinitionSchema>

export type ErrorDetails<
  Errors,
  Code extends string,
> = Code extends keyof NonNullable<Errors>
  ? NonNullable<Errors>[Code] extends {
      details: infer Details extends z.ZodType
    }
    ? [details: z.input<Details>]
    : []
  : []

/** A domain error that the operation runner exposes through the public contract. */
export class AppError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly details?: unknown
  ) {
    super(message)
    this.name = "AppError"
  }
}

/**
 * The failure of an operation call. `code` is an error the operation declares,
 * or `VALIDATION_FAILED`, `UNAUTHENTICATED` or `FORBIDDEN` from Def9 itself.
 */
export class Def9Error extends Error {
  readonly code: string
  readonly kind: ErrorKind
  readonly details: unknown
  /** The operation that failed, such as `feedback.submitVote`. */
  readonly operation: string

  constructor(failure: {
    code: string
    kind: ErrorKind
    message: string
    details?: unknown
    operation: string
  }) {
    super(failure.message)
    this.name = "Def9Error"
    this.code = failure.code
    this.kind = failure.kind
    this.details = failure.details
    this.operation = failure.operation
  }
}

export class PublicAppError extends AppError {
  constructor(code: string, message: string, details?: unknown) {
    super(code, errorMessageSchema.parse(message), details)
  }
}

export const moduleErrorsSchema = z.record(
  errorCodeSchema.refine(
    (code) => !reservedErrorCodes.has(code),
    "Reserved error code"
  ),
  errorDefinitionSchema
)

export const operationErrorsSchema = z
  .array(errorCodeSchema)
  .readonly()
  .refine(
    (codes) => new Set(codes).size === codes.length,
    "Operation error codes must be unique"
  )
  .optional()

export const builtInOperationErrors = {
  NOT_FOUND: { kind: "not_found", message: "Resource not found" },
  ALREADY_EXISTS: {
    kind: "conflict",
    message: "Another record already has this value",
    details: z
      .object({
        fields: z
          .array(z.string())
          .describe("Fields whose values must be unique, when known."),
      })
      .optional(),
  },
  INVALID_REFERENCE: {
    kind: "unprocessable_entity",
    message: "A field refers to a record that doesn't exist",
  },
  IN_USE: {
    kind: "conflict",
    message: "Other records still refer to this one",
  },
  RATE_LIMITED: {
    kind: "rate_limited",
    message: "Too many requests. Try again later.",
  },
} satisfies Record<string, ErrorDefinition>

export type BuiltInOperationErrorCode = keyof typeof builtInOperationErrors

export function getErrorDefinition(
  code: string,
  errors: z.output<typeof moduleErrorsSchema> | undefined
): ErrorDefinition | undefined {
  if (Object.hasOwn(builtInOperationErrors, code)) {
    return builtInOperationErrors[code as BuiltInOperationErrorCode]
  }
  return errors && Object.hasOwn(errors, code) ? errors[code] : undefined
}

/** Defines a named application error that operations can declare in their contract. */
export function error<const Definition extends ErrorDefinition>(
  definition: Definition
) {
  return errorDefinitionSchema.parse(definition) as Definition
}
