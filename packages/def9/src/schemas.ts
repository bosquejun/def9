import { z, ZodType } from "zod"

import { entitySchema } from "./entity.js"
import { paginationFields } from "./pagination.js"
import {
  appSetupSchema,
  databaseProviderSchema,
  frameworkProviderSchema,
} from "./providers.js"

const routeSegment = z.string().regex(/^[A-Za-z0-9_-]+$/)
const identityName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const identitySchema = z.strictObject({
  singular: identityName
    .optional()
    .describe("Override for the module’s singular resource name."),
  plural: identityName
    .optional()
    .describe("Override for the default collection name and model table name."),
})

const operationFields = {
  path: z
    .string()
    .regex(
      /^\/(?:\{id\}|[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/,
      'Expected "/", "/{id}", or a path with lowercase, hyphenated segments'
    )
    .optional()
    .describe(
      'Endpoint path under the module base URL. Use "/" for the collection or "/{id}" for an item. Defaults to the hyphenated operation name.'
    ),
  auth: z
    .literal("public")
    .describe(
      'Controls who can call this operation. "public" allows calls without authentication.'
    ),
  input: z
    .instanceof(ZodType)
    .describe("Zod schema that parses the input before invoking the handler."),
  output: z
    .instanceof(ZodType)
    .describe(
      "Zod schema that parses the handler result before returning it to the caller."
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

const paginate = z
  .literal(true)
  .describe(
    "Adds cursor and limit parameters, groups them under input.pagination, and returns pagination metadata for an array query."
  )
const unpaginatedQuerySchema = z.strictObject({
  ...operationFields,
  paginate: z.undefined().optional(),
})
const paginatedQueryFields = {
  ...operationFields,
  paginate,
  output: z.instanceof(z.ZodArray),
}
const paginatedQueryDefinitionSchema = z
  .strictObject({
    ...paginatedQueryFields,
    input: z.instanceof(z.ZodObject).optional(),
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
  unpaginatedQuerySchema,
  paginatedQueryDefinitionSchema,
])
export const querySchema = z
  .union([unpaginatedQuerySchema, paginatedQuerySchema])
  .describe("Definition of a read operation with input and output validation.")
export const queryOptionFields = { ...operationFields, paginate }

export const mutationSchema = z
  .strictObject({
    ...operationFields,
    method: z
      .enum(["POST", "PUT", "PATCH", "DELETE"])
      .default("POST")
      .describe("HTTP method used by the REST adapter. Defaults to POST."),
  })
  .describe("Definition of a write operation with input and output validation.")

const operationSchema = z
  .union([querySchema, mutationSchema])
  .describe("A query or mutation declared in a module contract.")

export const contractSchema = z
  .strictObject({
    api: z
      .strictObject({
        baseSegment: identityName.describe(
          "URL segment after /api/v1 for all operations in this module."
        ),
      })
      .optional()
      .describe("Optional override for the module's REST base path."),
    identity: identitySchema
      .optional()
      .describe(
        "Default naming for collections, model tables, and singular resources."
      ),
    entity: entitySchema
      .optional()
      .describe(
        "Public record schema used to derive the module's default model."
      ),
    operations: z
      .record(routeSegment, operationSchema)
      .describe(
        "Queries and mutations exposed by this module. An operation is a named action callers can invoke. The key also names its server handler."
      ),
  })
  .describe(
    "Operations and validation schemas shared between a module and its callers."
  )

export const moduleSchema = z
  .strictObject({
    id: routeSegment.describe(
      "Stable module identifier. Def9 derives default resource names from it."
    ),
    contract: contractSchema,
  })
  .describe("Def9 module definition shared by the server and its callers.")

export const serverModuleSchema = z
  .strictObject({
    module: moduleSchema,
    database: databaseProviderSchema
      .optional()
      .describe(
        "Database provider override for this module. Defaults to the app database."
      ),
    setup: appSetupSchema.describe(
      "Startup hook that returns handlers for this module."
    ),
  })
  .describe("Explicit server registration for a module and its dependencies.")

export type ServerModule = z.infer<typeof serverModuleSchema>

export function unwrapModule(entry: Module | ServerModule) {
  return "module" in entry ? entry.module : entry
}

export const appConfigSchema = z
  .strictObject({
    framework: frameworkProviderSchema
      .optional()
      .describe(
        "Host framework that mounts the module endpoints and starts the server."
      ),
    database: databaseProviderSchema
      .optional()
      .describe(
        "Shared database provider used for app migrations and module services."
      ),
    setup: appSetupSchema
      .optional()
      .describe(
        "Optional startup hook for registering handlers across installed modules."
      ),
    modules: z
      .array(z.union([moduleSchema, serverModuleSchema]))
      .readonly()
      .superRefine((modules, context) => {
        const ids = new Set<string>()
        for (const [index, entry] of modules.entries()) {
          const module = unwrapModule(entry)
          if (ids.has(module.id)) {
            context.addIssue({
              code: "custom",
              path: "module" in entry ? [index, "module", "id"] : [index, "id"],
              message: `Duplicate module ID: ${module.id}`,
            })
          }
          ids.add(module.id)
        }
      })
      .describe(
        "Installed modules and optional explicit server registrations. Module IDs must be unique."
      ),
  })
  .describe("Runtime configuration for a Def9 application.")

export type Query = z.infer<typeof querySchema>
export type Mutation = z.infer<typeof mutationSchema>
export type Operation = z.infer<typeof operationSchema>
export type Contract = z.infer<typeof contractSchema>
export type Module = z.infer<typeof moduleSchema>
export type AppConfig = z.infer<typeof appConfigSchema>
