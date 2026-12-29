import { z, type ZodObject, type ZodType } from "zod"

import { entitySchema, entityTimestampFields } from "./entity.ts"
import {
  declaredRateLimitSchema,
  type DeclaredRateLimit,
} from "../rate-limit/rules.ts"
import {
  mutation,
  mutationSchema,
  operationSchema,
  query,
  queryDraftSchema,
  type Operation,
} from "./operations.ts"
import {
  allowsVisitors,
  resourceAuthSchema,
  resourceOperationAuth,
  type defaultOperationAuth,
  type Permission,
} from "./permissions.ts"
import type { paginatedInput } from "../data/pagination.ts"
import { searchInput } from "../data/search.ts"
import { tenantScopeSchema, type TenantScope } from "../app/tenant.ts"

const resourceOperationNames = [
  "list",
  "get",
  "getMany",
  "create",
  "update",
  "remove",
] as const
const resourceOperationName = z.enum(resourceOperationNames)
export type ResourceOperationName = z.infer<typeof resourceOperationName>

const maxIds = 100
const generatedFields = ["id", ...Object.keys(entityTimestampFields)]

export const resourceOptionsSchema = z.strictObject({
  path: z
    .string()
    .regex(
      /^\/(?:[a-z0-9]+(?:-[a-z0-9]+)*(?:\/[a-z0-9]+(?:-[a-z0-9]+)*)*)?$/,
      'Expected "/" or a path with lowercase, hyphenated segments'
    )
    .optional()
    .describe(
      'Collection path under the module base URL. Use "/" to serve the resource at the base itself. Defaults to the hyphenated resource name.'
    ),
  auth: resourceAuthSchema,
  rateLimit: declaredRateLimitSchema
    .optional()
    .describe(
      "Limit for each generated operation, which is counted separately. Set false to skip the app's default limit. The app config can override it."
    ),
  tenant: tenantScopeSchema
    .optional()
    .describe(
      "Whether every generated operation runs inside a tenant, such as an organization. Define the model with tenant: true to keep each tenant's rows apart, or limit them in the policy's scope."
    ),
  readOnly: z
    .array(z.string())
    .readonly()
    .default([])
    .describe(
      "Entity fields that callers cannot set. The ID, timestamps, and owner field are always read-only."
    ),
  ownedBy: z
    .string()
    .optional()
    .describe(
      "Where create stores the caller's user ID. Name an entity field to show the owner in responses, or a column that only the model has to keep it on the server. Callers cannot set either. Pair it with a resource policy to limit who can read or change a row."
    ),
  operations: z
    .array(resourceOperationName)
    .nonempty()
    .readonly()
    .refine(
      (names) => new Set(names).size === names.length,
      "Resource operations must be unique"
    )
    .default([...resourceOperationNames])
    .describe("Operations to generate. Defaults to all six."),
  search: z
    .array(z.string())
    .nonempty()
    .readonly()
    .optional()
    .describe(
      "Text fields the list operation's search input looks in. The model declares the same ones."
    ),
})

/** A resource in a contract, with the operations generated from its entity. */
export const resourceSchema = z
  .strictObject({
    kind: z.literal("resource"),
    entity: entitySchema,
    path: resourceOptionsSchema.shape.path,
    auth: resourceAuthSchema,
    ownedBy: resourceOptionsSchema.shape.ownedBy,
    search: resourceOptionsSchema.shape.search,
    operations: z.partialRecord(resourceOperationName, operationSchema),
  })
  .describe(
    "Standard operations over one entity, declared in a module contract."
  )
export type Resource = z.infer<typeof resourceSchema>

/** A resource before defineContract() gives its operations their paths. */
export const resourceDraftSchema = resourceSchema.extend({
  operations: z.partialRecord(
    resourceOperationName,
    z.union([queryDraftSchema, mutationSchema])
  ),
})

export function isResource(entry: Operation | Resource): entry is Resource
export function isResource(entry: object): boolean
export function isResource(entry: object) {
  return "kind" in entry && entry.kind === "resource"
}

/** Lists every operation by its full name. A resource's are named like `items.create`. */
export function flattenOperations(
  operations: Readonly<Record<string, Operation | Resource>>
): [name: string, operation: Operation][] {
  return Object.entries(operations).flatMap(([name, entry]) =>
    isResource(entry)
      ? Object.entries(entry.operations).map(
          ([operation, definition]): [string, Operation] => [
            `${name}.${operation}`,
            definition,
          ]
        )
      : [[name, entry] satisfies [string, Operation]]
  )
}

type FieldName<Entity extends ZodObject> = Extract<
  keyof Entity["shape"],
  string
>

interface ResourceOptions<Field extends string> {
  path?: string
  auth?: z.input<typeof resourceAuthSchema>
  rateLimit?: DeclaredRateLimit
  /** Runs the operations inside a tenant, such as an organization. */
  tenant?: TenantScope
  readOnly?: readonly Field[]
  // Any name, since the model can keep the owner in a column of its own.
  // Listing the fields too makes editors suggest them.
  ownedBy?: Field | (string & {})
  operations?: readonly [ResourceOperationName, ...ResourceOperationName[]]
  /** Text fields the list operation's `search` input looks in. */
  search?: readonly [Field, ...Field[]]
}

/** The column `ownedBy` names, or `string` when the type doesn't say which. */
type OwnedBy<Options> = Options extends { ownedBy: infer Name extends string }
  ? Name
  : string

type Generated = "id" | keyof typeof entityTimestampFields
type Locked<Options> =
  | Generated
  | (Options extends { readOnly: readonly (infer Field extends string)[] }
      ? Field
      : never)
  | (string extends OwnedBy<Options> ? never : OwnedBy<Options>)
type Auth<Options> = Options extends { auth: infer Access }
  ? Access
  : typeof defaultOperationAuth

type OperationNames<Options> = Options extends {
  operations: readonly (infer Name)[]
}
  ? Extract<Name, ResourceOperationName>
  : ResourceOperationName
type GroupMember<Name> = Name extends "getMany" ? "get" : Name

/** What one operation requires: the resource's access, or the group's permission for it. */
type OperationAuth<Access, Name> = Access extends string | Permission
  ? Access
  : GroupMember<Name> extends keyof Access
    ? Access[GroupMember<Name>]
    : never

/** A permission group must have a permission for each operation. */
type GroupCoverage<Options> =
  Auth<Options> extends string | Permission
    ? unknown
    : {
        auth: {
          [Name in OperationNames<Options> as GroupMember<Name>]: Permission
        }
      }

/** The schema without defaults, so an omitted field stays unset. */
type WithoutDefault<Schema> = Schema extends
  z.ZodDefault<infer Inner> | z.ZodPrefault<infer Inner>
  ? WithoutDefault<Inner>
  : Schema extends z.ZodNullable<infer Inner extends z.core.SomeType>
    ? z.ZodNullable<Extract<WithoutDefault<Inner>, z.core.SomeType>>
    : Schema

const itemInput = z.strictObject({
  id: z.string().min(1).describe("ID of the record."),
})
const manyInput = z.strictObject({
  ids: z
    .union([
      z.array(z.string().min(1)),
      z.string().transform((ids) => ids.split(",")),
    ])
    .pipe(z.array(z.string().min(1)).min(1).max(maxIds))
    .describe(
      `IDs of the records, at most ${maxIds}. Over REST, separate them with commas.`
    ),
})

type ResourceOperations<
  Entity extends ZodObject,
  Field extends PropertyKey,
  Access,
  SearchShape extends z.core.$ZodShape = {},
> = {
  list: {
    auth: OperationAuth<Access, "list">
    paginate: true
    input: ReturnType<typeof paginatedInput<SearchShape, z.core.$strip>>
    output: z.ZodArray<Entity>
  }
  get: {
    auth: OperationAuth<Access, "get">
    input: typeof itemInput
    output: Entity
    errors: readonly ["NOT_FOUND"]
  }
  getMany: {
    auth: OperationAuth<Access, "getMany">
    input: typeof manyInput
    output: z.ZodArray<Entity>
  }
  create: {
    auth: OperationAuth<Access, "create">
    method: "POST"
    input: ZodObject<Omit<Entity["shape"], Field>, z.core.$strict>
    output: Entity
    errors: readonly ["ALREADY_EXISTS", "INVALID_REFERENCE"]
  }
  update: {
    auth: OperationAuth<Access, "update">
    method: "PATCH"
    input: ZodObject<
      {
        [Name in Exclude<keyof Entity["shape"], Field>]: z.ZodOptional<
          Extract<WithoutDefault<Entity["shape"][Name]>, z.core.SomeType>
        >
      } & (typeof itemInput)["shape"],
      z.core.$strict
    >
    output: Entity
    errors: readonly ["NOT_FOUND", "ALREADY_EXISTS", "INVALID_REFERENCE"]
  }
  remove: {
    auth: OperationAuth<Access, "remove">
    method: "DELETE"
    input: typeof itemInput
    output: ZodObject<{ id: z.ZodString }>
    errors: readonly ["NOT_FOUND", "IN_USE"]
  }
}

export type ResourceDefinition<Entity extends ZodObject, Options> = {
  kind: "resource"
  entity: Entity
  auth: Auth<Options>
  path?: string
  ownedBy?: OwnedBy<Options>
  search?: readonly string[]
  operations: Pick<
    ResourceOperations<
      Entity,
      Locked<Options>,
      Auth<Options>,
      Options extends { search: readonly unknown[] }
        ? { search: typeof searchInput }
        : {}
    >,
    OperationNames<Options>
  >
}

function withoutDefault(schema: ZodType): ZodType {
  const { description } = schema
  let inner = schema
  if (schema instanceof z.ZodDefault || schema instanceof z.ZodPrefault) {
    inner = withoutDefault(schema.unwrap() as ZodType)
  } else if (schema instanceof z.ZodNullable) {
    inner = withoutDefault(schema.unwrap() as ZodType).nullable()
  }
  return description && inner !== schema ? inner.describe(description) : inner
}

/**
 * Declares list, get, getMany, create, update, and remove operations over an
 * entity. Register the model that stores it, and its ownership policy, in
 * `defineHandlers()`.
 * @param entity Record schema from `defineEntity()`.
 * @param options Access requirement, field rules, and the operations to generate.
 */
export function resource<
  const Entity extends ZodObject,
  const Options extends ResourceOptions<FieldName<Entity>> = {},
>(
  entity: Entity,
  options?: Options &
    ResourceOptions<FieldName<Entity>> &
    GroupCoverage<NoInfer<Options>>
): ResourceDefinition<Entity, Options>
export function resource(entity: ZodObject, options: unknown = {}): unknown {
  const {
    path,
    auth,
    rateLimit,
    tenant,
    readOnly,
    ownedBy,
    operations,
    search,
  } = resourceOptionsSchema.parse(options)
  const { shape } = entitySchema.parse(entity)
  const locked = new Set([...generatedFields, ...readOnly])
  for (const field of locked) {
    if (!Object.hasOwn(shape, field)) {
      throw new Error(
        `Expected ${field} to be a field of the resource's entity`
      )
    }
  }
  if (ownedBy !== undefined) {
    if (generatedFields.includes(ownedBy)) {
      throw new Error(`Def9 sets ${ownedBy}, so it cannot name the owner`)
    }
    if (auth === "public") {
      throw new Error(
        `A public resource has no caller to store in ${ownedBy}. Require auth or remove ownedBy.`
      )
    }
    if (
      operations.includes("create") &&
      allowsVisitors(resourceOperationAuth(auth, "create"))
    ) {
      throw new Error(
        `A visitor can't be stored in ${ownedBy}. Require a permission without visitors: true to create records, or remove ownedBy.`
      )
    }
    // Without such a field, defineHandlers() looks for the column in the model.
    locked.add(ownedBy)
  }
  const names = new Set<string>(operations)
  if (names.has("create")) {
    for (const field of readOnly) {
      if (generatedFields.includes(field) || field === ownedBy) continue
      if (!shape[field].safeParse(undefined).success) {
        throw new Error(
          `Read-only field ${field} needs a default so the resource can create records`
        )
      }
    }
  }
  for (const field of search ?? []) {
    if (!Object.hasOwn(shape, field)) {
      throw new Error(
        `Expected ${field} to be a field of the resource's entity`
      )
    }
  }
  const writable = Object.entries(shape).filter(([name]) => !locked.has(name))
  const item = { input: itemInput, errors: ["NOT_FOUND"] } as const
  // The contract can't see the model's keys, so every resource declares these.
  const refusedWrite = ["ALREADY_EXISTS", "INVALID_REFERENCE"] as const
  const generated: Record<ResourceOperationName, object> = {
    list: search
      ? query({
          paginate: true,
          input: z.object({ search: searchInput }),
          output: entity.array(),
        })
      : query({ paginate: true, output: entity.array() }),
    get: query({ ...item, output: entity }),
    getMany: query({ input: manyInput, output: entity.array() }),
    create: mutation({
      input: z.strictObject(Object.fromEntries(writable)),
      output: entity,
      errors: refusedWrite,
    }),
    update: mutation({
      ...item,
      errors: [...item.errors, ...refusedWrite],
      method: "PATCH",
      input: z.strictObject({
        ...Object.fromEntries(
          writable.map(([name, field]) => [
            name,
            withoutDefault(field).optional(),
          ])
        ),
        ...itemInput.shape,
      }),
      output: entity,
    }),
    remove: mutation({
      ...item,
      errors: [...item.errors, "IN_USE"],
      method: "DELETE",
      output: z.object({
        id: z.string().describe("ID of the removed record."),
      }),
    }),
  }
  return resourceDraftSchema.parse({
    kind: "resource",
    ...(search && { search }),
    entity,
    path,
    auth,
    ownedBy,
    operations: Object.fromEntries(
      Object.entries(generated)
        .filter(([name]) => names.has(name))
        .map(([name, operation]) => [
          name,
          {
            ...operation,
            auth: resourceOperationAuth(auth, name),
            rateLimit,
            ...(tenant && { tenant }),
          },
        ])
    ),
  })
}
