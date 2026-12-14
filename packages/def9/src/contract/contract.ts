import { z } from "zod"

import { entitySchema } from "./entity.ts"
import {
  getErrorDefinition,
  moduleErrorsSchema,
  type BuiltInOperationErrorCode,
} from "./errors.ts"
import {
  mutationSchema,
  operationSchema,
  queryDraftSchema,
  type WithDefaultAuth,
} from "./operations.ts"
import {
  hasDeclaredPermission,
  permissionsSchema,
  type PermissionPath,
} from "./permissions.ts"

export const routeSegment = z.string().regex(/^[A-Za-z0-9_-]+$/)
const identityName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const identitySchema = z.strictObject({
  singular: identityName
    .optional()
    .describe("Override for the module’s singular resource name."),
  plural: identityName
    .optional()
    .describe("Override for the default collection name and model table name."),
})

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

export type Contract = z.infer<typeof contractSchema>
export type ContractDefinition = z.input<typeof contractDefinitionSchema>

interface ContractOptions extends ContractDefinition {
  api?: Contract["api"]
  identity?: Contract["identity"]
  entity?: Contract["entity"]
  permissions?: Contract["permissions"]
  errors?: Contract["errors"]
  operations: ContractDefinition["operations"]
}

type PermissionReferences<Definition extends ContractDefinition> = {
  [
    Name in keyof Definition["operations"]
  ]: Definition["operations"][Name]["auth"] extends {
    permission: infer Permission
  }
    ? Permission extends PermissionPath<NonNullable<Definition["permissions"]>>
      ? unknown
      : { auth: { permission: never } }
    : unknown
}

type ErrorReferences<Definition extends ContractDefinition> = {
  [
    Name in keyof Definition["operations"]
  ]: Definition["operations"][Name] extends {
    errors: readonly (infer Code)[]
  }
    ? Exclude<
        Code,
        BuiltInOperationErrorCode | keyof NonNullable<Definition["errors"]>
      > extends never
      ? unknown
      : { errors: never }
    : unknown
}

type OutputRequirements<Definition extends ContractDefinition> =
  Definition extends { entity: z.ZodObject }
    ? unknown
    : { [Name in keyof Definition["operations"]]: { output: z.ZodType } }

type ResolvedQuery<Operation, Entity extends z.ZodObject> = WithDefaultAuth<
  ResolvedOutput<Operation, Entity>
>

type ResolvedOutput<Operation, Entity extends z.ZodObject> = Operation extends {
  output: z.ZodType
}
  ? Operation
  : Omit<Operation, "output"> & {
      output:
        | Extract<
            Operation extends { output?: infer Output } ? Output : never,
            z.ZodType
          >
        | (Operation extends { paginate: true } ? z.ZodArray<Entity> : Entity)
    }

type ResolvedContract<Definition extends ContractDefinition> = Omit<
  Definition,
  "operations"
> & {
  operations: {
    [Name in keyof Definition["operations"]]: ResolvedQuery<
      Definition["operations"][Name],
      NonNullable<Definition["entity"]>
    >
  }
}

/**
 * Validates the module's named operations and preserves their names and schemas for type inference.
 * @param definition The module's public operation definitions, before handlers are attached.
 */
export function defineContract<const Definition extends ContractDefinition>(
  definition: Definition &
    ContractOptions & {
      operations: PermissionReferences<NoInfer<Definition>> &
        ErrorReferences<NoInfer<Definition>> &
        OutputRequirements<NoInfer<Definition>>
    }
): ResolvedContract<Definition> {
  const parsed = contractDefinitionSchema.parse(definition)
  const { entity, operations } = parsed
  const resolvedOperations = entity
    ? Object.fromEntries(
        Object.entries(operations).map(([name, operation]) => [
          name,
          operation.output === undefined
            ? {
                ...operation,
                output:
                  "paginate" in operation && operation.paginate
                    ? entity.array()
                    : entity,
              }
            : operation,
        ])
      )
    : operations

  return contractSchema.parse({
    ...parsed,
    operations: resolvedOperations,
  }) as ResolvedContract<Definition>
}
