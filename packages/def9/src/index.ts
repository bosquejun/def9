import { z } from "zod"

import type { PermissionPath } from "./auth.js"
import type { BuiltInOperationErrorCode } from "./operation-errors.js"
import { paginatedInput } from "./pagination.js"

import {
  appConfigSchema,
  contractDefinitionSchema,
  contractSchema,
  moduleSchema,
  mutationSchema,
  queryDefinitionSchema,
  queryDraftSchema,
  type AppConfig,
  type Contract,
  type ContractDefinition,
  type Module,
  type Mutation,
  type Operation,
  type Query,
} from "./schemas.js"

export type { Migration, MigrationProvider } from "kysely/migration"
export type { AppConfig, Contract, Module, Mutation, Operation, Query }
export {
  definePermissions,
  type AuthCredentials,
  type AuthProvider,
  type AuthUser,
} from "./auth.js"
export { defineEntity } from "./entity.js"
export type {
  DatabaseConnection,
  DatabaseProvider,
  FrameworkProvider,
} from "./providers.js"
export { createId, id } from "./id.js"
export {
  error,
  type ErrorDefinition,
  type ErrorKind,
} from "./operation-errors.js"
export { addEntityColumns } from "./migration-columns.js"
export { paginationMetaSchema } from "./pagination.js"
export type { ModelReadOptions } from "./model-access.js"

interface OperationOptions extends Pick<
  Query,
  "path" | "auth" | "input" | "errors" | "label" | "description"
> {
  path?: Query["path"]
  auth: Query["auth"]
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

interface MutationOptions
  extends OperationOptions, Omit<MutationInput, keyof OperationOptions> {
  method?: MutationInput["method"]
  output: Mutation["output"]
}

interface ContractOptions extends ContractDefinition {
  api?: Contract["api"]
  identity?: Contract["identity"]
  entity?: Contract["entity"]
  permissions?: Contract["permissions"]
  errors?: Contract["errors"]
  operations: ContractDefinition["operations"]
}

/**
 * Declares a read operation with Zod input and output schemas. The REST adapter serves queries over GET.
 * @param definition Access requirement, Zod schemas, and optional endpoint path.
 */
export function query<const Definition extends PaginatedQueryOptions>(
  definition: Definition & PaginatedQueryOptions
): Omit<Definition, "input"> & {
  input: PaginatedInput<
    Definition extends { input: infer Input } ? Input : undefined
  >
}
export function query<const Definition extends QueryOptions>(
  definition: Definition & QueryOptions
): Definition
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
  return mutationSchema.parse(definition) as Omit<Definition, "method"> & {
    method: Method
  }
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

type ResolvedQuery<Operation, Entity extends z.ZodObject> = Operation extends {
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

/** Declares a module ID and its contract. */
export function defineModule<const Definition extends Module>(
  definition: Definition &
    Record<Exclude<keyof Definition, keyof Module>, never>
) {
  return moduleSchema.parse(definition) as Definition
}

/** Validates the installed modules and the providers used when the application starts. */
export function defineConfig<
  const Modules extends AppConfig["modules"],
  const Database extends DatabaseProvider | undefined = undefined,
>(
  definition: Omit<AppConfig, "modules" | "database" | "setup"> & {
    modules: Modules
    database?: Database
    setup?: AppSetup<NoInfer<Database>>
  }
) {
  appConfigSchema.parse(definition)
  // Handler groups are attached to module instances by reference.
  return definition
}
import type { AppSetup, DatabaseProvider } from "./providers.js"
