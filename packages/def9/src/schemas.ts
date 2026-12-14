import { z, ZodType } from "zod"

import {
  authProviderSchema,
  hasDeclaredPermission,
  operationAuthSchema,
  permissionsSchema,
} from "./auth.js"
import { entitySchema } from "./entity.js"
import {
  getErrorDefinition,
  moduleErrorsSchema,
  operationErrorsSchema,
} from "./operation-errors.js"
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
  auth: operationAuthSchema,
  input: z
    .instanceof(ZodType)
    .describe("Zod schema that parses the input before invoking the handler."),
  output: z
    .instanceof(ZodType)
    .describe(
      "Zod schema that parses the handler result before returning it to the caller."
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
const paginatedOutputSchema = z.instanceof(z.ZodArray).optional()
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
  output: z.instanceof(z.ZodArray),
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
  })
  .describe("Definition of a write operation with input and output validation.")

const operationSchema = z
  .union([querySchema, mutationSchema])
  .describe("A query or mutation declared in a module contract.")

const contractShapeSchema = z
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
    errors: moduleErrorsSchema
      .optional()
      .describe(
        "Module-specific error definitions that operations can reference."
      ),
    permissions: permissionsSchema
      .optional()
      .describe(
        "Named permissions that operations in this module can require."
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

export const contractDefinitionSchema = contractShapeSchema
  .extend({
    operations: z.record(
      routeSegment,
      z.union([queryDraftSchema, mutationSchema])
    ),
  })
  .superRefine(({ entity, operations }, context) => {
    if (entity) return
    for (const [name, operation] of Object.entries(operations)) {
      if (operation.output !== undefined) continue
      context.addIssue({
        code: "custom",
        path: ["operations", name, "output"],
        message: "A query without an output requires a contract entity",
      })
    }
  })

export const contractSchema = contractShapeSchema.superRefine(
  ({ permissions, errors, operations }, context) => {
    for (const [name, operation] of Object.entries(operations)) {
      const { auth } = operation
      if (
        typeof auth === "object" &&
        !hasDeclaredPermission(permissions, auth.permission)
      ) {
        context.addIssue({
          code: "custom",
          path: ["operations", name, "auth", "permission"],
          message: `Unknown module permission "${auth.permission}"`,
        })
      }
      for (const [index, code] of (operation.errors ?? []).entries()) {
        if (getErrorDefinition(code, errors)) continue
        context.addIssue({
          code: "custom",
          path: ["operations", name, "errors", index],
          message: `Unknown operation error code "${code}"`,
        })
      }
    }
  }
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
    auth: authProviderSchema
      .optional()
      .describe(
        "Provider that resolves callers and checks their module permissions."
      ),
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
  .superRefine(({ auth, modules }, context) => {
    if (auth) return
    const module = modules
      .map(unwrapModule)
      .find(({ contract }) =>
        Object.values(contract.operations).some(
          (operation) => operation.auth !== "public"
        )
      )
    if (module) {
      context.addIssue({
        code: "custom",
        path: ["auth"],
        message: `Module ${module.id} requires an auth provider`,
      })
    }
  })

export type Query = z.infer<typeof querySchema>
export type Mutation = z.infer<typeof mutationSchema>
export type Operation = z.infer<typeof operationSchema>
export type Contract = z.infer<typeof contractSchema>
export type ContractDefinition = z.input<typeof contractDefinitionSchema>
export type Module = z.infer<typeof moduleSchema>
export type AppConfig = z.infer<typeof appConfigSchema>
