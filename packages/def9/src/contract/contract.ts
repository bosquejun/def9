import { z } from "zod"

import { tenantScopeSchema } from "../app/tenant.ts"
import { entitySchema } from "./entity.ts"
import { extensionPointsSchema } from "./extensions.ts"
import { eventsSchema } from "./events.ts"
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
  declaresPermission,
  permissionsSchema,
  type DeclaredPermission,
} from "./permissions.ts"
import {
  flattenOperations,
  resourceDraftSchema,
  resourceSchema,
} from "./resource.ts"

export const routeSegment = z.string().regex(/^[A-Za-z0-9_-]+$/)
const resourceName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const namingSchema = z.strictObject({
  singular: resourceName
    .optional()
    .describe("Override for the module’s singular resource name."),
  plural: resourceName
    .optional()
    .describe("Override for the default collection name and model table name."),
})

const contractShapeSchema = z
  .strictObject({
    api: z
      .strictObject({
        baseSegment: resourceName.describe(
          "URL segment after /api/v1 for all operations in this module."
        ),
      })
      .optional()
      .describe("Optional override for the module's REST base path."),
    naming: namingSchema
      .optional()
      .describe(
        "Default naming for collections, model tables, and singular resources."
      ),
    tenant: tenantScopeSchema
      .optional()
      .describe(
        "Whether the contract's operations run inside a tenant, such as an organization. An operation's own tenant field overrides it."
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
        "Permissions from definePermissions() that operations in this module can require."
      ),
    extensionPoints: extensionPointsSchema
      .optional()
      .describe(
        "Things the module asks the app for, declared with extension(). Services call them with use(), and the app fills them with bind()."
      ),
    events: eventsSchema
      .optional()
      .describe(
        "Things that happen in the module, declared with event(). Services emit them, and listeners the app sets up with on() react."
      ),
    operations: z
      .record(routeSegment, z.union([operationSchema, resourceSchema]))
      .describe(
        "Queries, mutations, and resources exposed by this module. An operation is a named action callers can invoke. The key also names its server handler."
      ),
  })
  .describe(
    "Operations and validation schemas shared between a module and its callers."
  )

export const contractDefinitionSchema = contractShapeSchema
  .extend({
    operations: z.record(
      routeSegment,
      z.union([queryDraftSchema, mutationSchema, resourceDraftSchema])
    ),
  })
  .superRefine(({ entity, operations }, context) => {
    if (entity) return
    for (const [name, operation] of Object.entries(operations)) {
      if ("kind" in operation || operation.output !== undefined) continue
      context.addIssue({
        code: "custom",
        path: ["operations", name, "output"],
        message: "A query without an output requires a contract entity",
      })
    }
  })

export const contractSchema = contractShapeSchema
  .extend({
    features: z
      .record(
        routeSegment,
        z.strictObject({
          operations: z.array(z.string()),
          baseSegment: resourceName.optional(),
        })
      )
      .optional()
      .describe(
        "Operation names and REST base by feature, set by combineContracts(). Adapters use it to route and to group their documentation."
      ),
  })
  .superRefine(({ permissions, errors, operations }, context) => {
    for (const [name, operation] of flattenOperations(operations)) {
      const { auth } = operation
      if (typeof auth === "object" && !declaresPermission(permissions, auth)) {
        context.addIssue({
          code: "custom",
          path: ["operations", name, "auth"],
          message: `Unknown module permission "${auth.name}"`,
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
  })

export type Contract = z.infer<typeof contractSchema>
export type ContractDefinition = z.input<typeof contractDefinitionSchema>

interface ContractOptions extends ContractDefinition {
  api?: Contract["api"]
  naming?: Contract["naming"]
  entity?: Contract["entity"]
  permissions?: Contract["permissions"]
  errors?: Contract["errors"]
  extensionPoints?: Contract["extensionPoints"]
  events?: Contract["events"]
  operations: ContractDefinition["operations"]
}

/** The names of the permissions an operation, or a resource's group, requires. */
type RequiredNames<Auth> = Auth extends { name: infer Name extends string }
  ? Name
  : Auth extends string | undefined
    ? never
    : RequiredNames<Auth[keyof Auth]>

type PermissionReferences<Definition extends ContractDefinition> = {
  [Name in keyof Definition["operations"]]: Exclude<
    RequiredNames<Definition["operations"][Name]["auth"]>,
    DeclaredPermission<NonNullable<Definition["permissions"]>>["name"]
  > extends never
    ? unknown
    : { auth: never }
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
    : {
        [
          Name in keyof Definition["operations"]
        ]: Definition["operations"][Name] extends {
          kind: "resource"
        }
          ? unknown
          : { output: z.ZodType }
      }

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
    [
      Name in keyof Definition["operations"]
    ]: Definition["operations"][Name] extends {
      kind: "resource"
    }
      ? Definition["operations"][Name]
      : ResolvedQuery<
          Definition["operations"][Name],
          NonNullable<Definition["entity"]>
        >
  }
}

function resourcePath(name: string) {
  const segment = name
    .replace(/([a-z0-9])([A-Z])/g, "$1-$2")
    .replaceAll("_", "-")
    .toLowerCase()
  return `/${segment}`
}

/** Gives a resource's operations their paths. */
function resolveResource(
  name: string,
  resource: z.output<typeof resourceDraftSchema>
) {
  const collection = resource.path ?? resourcePath(name)
  const base = collection === "/" ? "" : collection
  const paths: Record<string, string> = {
    list: collection,
    create: collection,
    getMany: `${base}/get-many`,
  }
  return {
    ...resource,
    operations: Object.fromEntries(
      Object.entries(resource.operations).map(([operation, definition]) => [
        operation,
        {
          ...definition,
          path: paths[operation] ?? `${base}/{id}`,
        },
      ])
    ),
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
  const { entity, operations, tenant } = parsed
  // Each operation carries the contract's tenant scope, so a combined
  // contract and a client see it too.
  const scoped = <Operation extends { tenant?: unknown }>(
    operation: Operation
  ) =>
    tenant && operation.tenant === undefined
      ? { ...operation, tenant }
      : operation
  const resolvedOperations = Object.fromEntries(
    Object.entries(operations).map(([name, operation]) => {
      if ("kind" in operation) {
        const resource = resolveResource(name, operation)
        return [
          name,
          {
            ...resource,
            operations: Object.fromEntries(
              Object.entries(resource.operations).map(([key, definition]) => [
                key,
                scoped(definition),
              ])
            ),
          },
        ]
      }
      if (operation.output !== undefined || !entity) {
        return [name, scoped(operation)]
      }
      const output =
        "paginate" in operation && operation.paginate ? entity.array() : entity
      return [name, scoped({ ...operation, output })]
    })
  )

  return contractSchema.parse({
    ...parsed,
    operations: resolvedOperations,
  }) as ResolvedContract<Definition>
}
