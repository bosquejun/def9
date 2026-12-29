import { z, ZodType } from "zod"

import { paginatedInput, paginationFields } from "../data/pagination.ts"
import { operationErrorsSchema } from "./errors.ts"
import { declaredRateLimitSchema } from "../rate-limit/rules.ts"
import { tenantScopeSchema } from "../app/tenant.ts"
import {
  allowsVisitors,
  operationAuthSchema,
  type defaultOperationAuth,
} from "./permissions.ts"
import { webhookSchema } from "./webhook-schema.ts"

const objectOutputMessage =
  "Expected a Zod object output, or an array of objects for a list. Success data is never null or a scalar, so return { success: true } when there is nothing else to report."

/** A paginated query returns an array of objects. */
const objectArrayOutput = z
  .instanceof(z.ZodArray)
  .refine(
    (output) => output.element instanceof z.ZodObject,
    "Expected a Zod array of objects"
  )

/** Output for an operation with nothing else to report: its data is `{ success: true }`. */
export const successOutput = z
  .strictObject({ success: z.literal(true) })
  .describe("Confirms that the operation succeeded.")

const operationFields = {
  path: z
    .string()
    .regex(
      /^\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*\/)*(?:\{id\}|[a-z0-9]+(?:-[a-z0-9]+)*))?$/,
      'Expected "/", "/{id}", or a path with lowercase, hyphenated segments that may end in "/{id}"'
    )
    .optional()
    .describe(
      'Endpoint path under the module base URL. Use "/" for the collection, "/{id}" for an item, or a path such as "/reports/{id}". Defaults to the hyphenated operation name.'
    ),
  auth: operationAuthSchema,
  tenant: tenantScopeSchema.optional(),
  rateLimit: declaredRateLimitSchema.optional(),
  input: z
    .instanceof(ZodType)
    .describe("Zod schema that parses the input before invoking the handler."),
  output: z
    .custom<z.ZodObject | z.ZodArray<z.ZodObject>>(
      (output) =>
        output instanceof z.ZodObject ||
        (output instanceof z.ZodArray && output.element instanceof z.ZodObject),
      objectOutputMessage
    )
    .describe(
      "Zod object schema, or array of objects for a list, that parses the handler result before returning it to the caller. Success data is never null or a scalar: return { success: true } when there is nothing else to report."
    ),
  errors: operationErrorsSchema.describe(
    "Expected error codes the handler can raise for this operation."
  ),
  label: z
    .string()
    .refine((label) => label.trim().length > 0, "Expected a nonempty label")
    .optional()
    .describe(
      "Display name for the endpoint in the API reference. Defaults to the title-cased operation name."
    ),
  description: z
    .string()
    .optional()
    .describe("Human-readable summary of what the operation does."),
}

const queryOutputSchema = operationFields.output
  .optional()
  .describe(
    "Zod schema for the result. Defaults to the contract entity, or its array schema for a paginated query."
  )
const paginatedOutputSchema = objectArrayOutput.optional()
const unpaginatedQueryFields = {
  ...operationFields,
  paginate: z.undefined().optional(),
}
const paginate = z
  .literal(true)
  .describe(
    "Adds cursor and limit parameters, groups them under input.pagination, and returns pagination metadata for an array query."
  )
const unpaginatedQuerySchema = z.strictObject(unpaginatedQueryFields)
const unpaginatedQueryDraftSchema = z.strictObject({
  ...unpaginatedQueryFields,
  output: queryOutputSchema,
})
const paginatedQueryFields = {
  ...operationFields,
  paginate,
  output: objectArrayOutput,
}
const paginatedQueryDefinitionSchema = z
  .strictObject({
    ...paginatedQueryFields,
    input: z.instanceof(z.ZodObject).optional(),
    output: paginatedOutputSchema,
  })
  .superRefine(({ input }, context) => {
    for (const field of [...Object.keys(paginationFields), "pagination"]) {
      if (input && Object.hasOwn(input.shape, field)) {
        context.addIssue({
          code: "custom",
          path: ["input", field],
          message: "Reserved pagination input field",
        })
      }
    }
  })
const paginatedQuerySchema = z.strictObject({
  ...paginatedQueryFields,
  input: z
    .instanceof(z.ZodPipe)
    .refine(
      (input) =>
        input.in instanceof z.ZodObject &&
        input.in.shape.limit === paginationFields.limit &&
        input.in.shape.cursor === paginationFields.cursor,
      "Use query() to add pagination input fields"
    ),
})

export const queryDefinitionSchema = z.union([
  unpaginatedQueryDraftSchema,
  paginatedQueryDefinitionSchema,
])
export const querySchema = z
  .union([unpaginatedQuerySchema, paginatedQuerySchema])
  .describe("Definition of a read operation with input and output validation.")
export const queryDraftSchema = z.union([
  unpaginatedQueryDraftSchema,
  paginatedQuerySchema.extend({ output: paginatedOutputSchema }),
])
export const queryOptionFields = {
  ...operationFields,
  output: queryOutputSchema,
  paginate,
}

export const mutationSchema = z
  .strictObject({
    ...operationFields,
    method: z
      .enum(["POST", "PUT", "PATCH", "DELETE"])
      .default("POST")
      .describe("HTTP method used by the REST adapter. Defaults to POST."),
    idempotent: z
      .literal(true)
      .optional()
      .describe(
        "Lets a caller that lost the response send the request again with the same Idempotency-Key. It gets the first answer, and the operation never runs twice. Def9 stores each answer for a day, so leave it off when the answer holds a one-time secret. Needs a signed-in caller and a database."
      ),
    webhook: webhookSchema.optional(),
  })
  .superRefine(({ auth, idempotent }, context) => {
    if (!idempotent || !allowsVisitors(auth)) return
    context.addIssue({
      code: "custom",
      path: ["idempotent"],
      message:
        auth === "public"
          ? "A public operation can't be idempotent, because a key belongs to a signed-in caller"
          : "An operation that visitors may be allowed to call can't be idempotent, because a key belongs to a signed-in caller",
    })
  })
  .describe("Definition of a write operation with input and output validation.")

export const operationSchema = z
  .union([querySchema, mutationSchema])
  .describe("A query or mutation declared in a module contract.")

export type Query = z.infer<typeof querySchema>
export type Mutation = z.infer<typeof mutationSchema>
export type Operation = z.infer<typeof operationSchema>

interface OperationOptions extends Pick<
  Query,
  "path" | "input" | "errors" | "label" | "description" | "rateLimit"
> {
  path?: Query["path"]
  auth?: Query["auth"]
  rateLimit?: Query["rateLimit"]
  input: Query["input"]
  output?: Query["output"]
  errors?: Query["errors"]
  label?: Query["label"]
  description?: Query["description"]
}

interface QueryOptions extends OperationOptions {
  paginate?: undefined
}

interface PaginatedQueryOptions extends Omit<
  OperationOptions,
  "input" | "output"
> {
  paginate: true
  input?: z.ZodObject
  output?: z.ZodArray
}

type PaginatedInput<Input> = Input extends z.ZodObject
  ? ReturnType<typeof paginatedInput<Input["shape"], Input["_zod"]["config"]>>
  : ReturnType<typeof paginatedInput<{}, z.core.$strip>>

type MutationInput = z.input<typeof mutationSchema>

/** Types an operation definition with the access level Def9 applies when `auth` is omitted. */
export type WithDefaultAuth<Definition> = Definition extends { auth: unknown }
  ? Definition
  : Definition & { auth: typeof defaultOperationAuth }

interface MutationOptions
  extends OperationOptions, Omit<MutationInput, keyof OperationOptions> {
  method?: MutationInput["method"]
  output: Mutation["output"]
}

/**
 * Declares a read operation with Zod input and output schemas. The REST adapter serves queries over GET.
 * @param definition Access requirement, Zod schemas, and optional endpoint path.
 */
export function query<const Definition extends PaginatedQueryOptions>(
  definition: Definition & PaginatedQueryOptions
): WithDefaultAuth<
  Omit<Definition, "input"> & {
    input: PaginatedInput<
      Definition extends { input: infer Input } ? Input : undefined
    >
  }
>
export function query<const Definition extends QueryOptions>(
  definition: Definition & QueryOptions
): WithDefaultAuth<Definition>
export function query(
  definition: QueryOptions | PaginatedQueryOptions
): unknown {
  const parsed = queryDefinitionSchema.parse(definition)
  if (!parsed.paginate) return parsed

  return queryDraftSchema.parse({
    ...parsed,
    input: paginatedInput(parsed.input ?? z.object({})),
  })
}

/**
 * Declares a write operation with Zod input and output schemas. The REST adapter reads a JSON body.
 * @param definition Access requirement, Zod schemas, and optional endpoint path and HTTP method.
 */
export function mutation<const Definition extends MutationInput>(
  definition: Definition & MutationOptions
) {
  type Method = "method" extends keyof Definition
    ? | Exclude<Definition["method"], undefined>
      | (undefined extends Definition["method"] ? "POST" : never)
    : "POST"
  return mutationSchema.parse(definition) as WithDefaultAuth<
    Omit<Definition, "method"> & { method: Method }
  >
}
