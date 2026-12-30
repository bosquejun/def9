import { z, ZodObject, type ZodType } from "zod"

import { entityTimestampFields } from "../../contract/entity.ts"
import type { Module } from "../../contract/module.ts"
import type { Resource } from "../../contract/resource.ts"
import { tenantColumn } from "../model.ts"
import type { UseService } from "../services.ts"
import {
  findResource,
  policyRulesSchema,
  type EntityOf,
  type PolicyRow,
  type PrivateOwner,
  type ResourcePolicy,
} from "./policy.ts"

/** The server side of a resource: the model that stores it, its ownership policy, and what follows a removal. */
export type ResourceHandler<Definition extends Module, Name extends string> = {
  model: {
    module: Definition
    table: string
    primaryKey: { column: "id"; prefix?: string }
    schema: ZodObject & {
      shape: EntityOf<Definition, Name>["shape"] &
        Record<PrivateOwner<Definition, Name>, ZodType<string | null>>
    }
    createId?(): string
  }
  policy?: ResourcePolicy<Definition, Name>
  /**
   * Runs once a row is deleted, such as to emit an event about it. It never
   * runs for a removal that was refused or that someone else got to first.
   * The row is as it was just before.
   */
  afterRemove?(context: {
    row: PolicyRow<Definition, Name>
    use: UseService<Definition>
  }): void | Promise<void>
}

const registrationSchema = z.strictObject({
  model: z.looseObject({
    module: z.unknown(),
    table: z.string(),
    primaryKey: z.looseObject({ column: z.literal("id") }),
    schema: z.instanceof(ZodObject),
    tenant: z.boolean().optional(),
    search: z.array(z.string()).readonly().optional(),
  }),
  policy: z
    .strictObject({
      module: z.unknown(),
      resource: z.string(),
      rules: policyRulesSchema,
    })
    .optional(),
  afterRemove: z
    .custom<(context: never) => unknown>(
      (value) => typeof value === "function",
      "Expected a function"
    )
    .optional()
    .describe("Runs once a row is deleted."),
})

/** Whether a new row can leave the column out, as the model parses it. */
function canBeLeftOut(column: ZodType) {
  try {
    return z.object({ column }).safeParse({}).success
  } catch {
    // An async schema can't be tried here, so the first write decides.
    return true
  }
}

/** Refuses a model with a column that neither callers nor Def9 fill on create. */
function checkCreate(
  label: string,
  { operations, ownedBy }: Resource,
  model: z.output<typeof registrationSchema>["model"]
) {
  if (!operations.create) return
  const filled = new Set([
    ...Object.keys((operations.create.input as ZodObject).shape),
    model.primaryKey.column,
    ...Object.keys(entityTimestampFields),
    ...(ownedBy === undefined ? [] : [ownedBy]),
    ...(model.tenant ? [tenantColumn] : []),
  ])
  for (const [name, column] of Object.entries(model.schema.shape)) {
    if (filled.has(name) || canBeLeftOut(column as ZodType)) continue
    throw new Error(
      `Nothing sets the ${name} column of the model for ${label}, so every create would fail. Add a default, such as .nullable().default(null), or leave create out of the resource's operations.`
    )
  }
}

/** Refuses a model that can't store the owner of a resource's rows. */
function checkOwner(
  label: string,
  ownedBy: string,
  model: z.output<typeof registrationSchema>["model"]
) {
  if (model.tenant && ownedBy === tenantColumn) {
    throw new Error(
      `Def9 sets ${tenantColumn} on the model for ${label}, so ownedBy cannot name it. Store the owner in another column, such as ownerId.`
    )
  }
  if (!Object.hasOwn(model.schema.shape, ownedBy)) {
    throw new Error(
      `The model for ${label} has no ${ownedBy} column, so ownedBy has nowhere to store the owner. Add the column to the model, such as columns: { ${ownedBy}: z.string() } in defineModel(), or set ownedBy to a column it has.`
    )
  }
}

/** Checks that a resource's model and policy belong to it, and that its operations can work. */
export function parseResourceHandler(
  module: Module,
  name: string,
  value: unknown
) {
  const label = `${module.id}.${name}`
  const resource = findResource(module, name)
  const result = registrationSchema.safeParse(value)
  if (!result.success) {
    throw new Error(
      `Expected { model, policy?, afterRemove? } as the handler for resource ${label}: ${z.prettifyError(result.error)}`
    )
  }
  const { model, policy, afterRemove } = result.data
  if (model.module !== module) {
    throw new Error(`The model for ${label} belongs to another module`)
  }
  for (const field of Object.keys(resource.entity.shape)) {
    if (!Object.hasOwn(model.schema.shape, field)) {
      throw new Error(`The model for ${label} has no ${field} column`)
    }
  }
  if (resource.ownedBy !== undefined) {
    checkOwner(label, resource.ownedBy, model)
  }
  // With "optional", a call that names no tenant would reach the model and throw.
  const scopes = Object.values(resource.operations).map((op) => op.tenant)
  if (model.tenant && scopes.some((scope) => scope !== "required")) {
    throw new Error(
      `The model for ${label} belongs to a tenant, so every call needs one. Set tenant: "required" in the resource's defineContract(), or remove tenant: true from the model.`
    )
  }
  if (afterRemove && !resource.operations.remove) {
    throw new Error(
      `The resource ${label} has afterRemove but no remove operation, so it would never run`
    )
  }
  checkCreate(label, resource, model)
  const unsearchable = resource.search?.find(
    (field) => !model.search?.includes(field)
  )
  if (unsearchable) {
    throw new Error(
      `The resource ${label} searches ${unsearchable}, which its model doesn't. Add search: [${resource.search!.map((field) => `"${field}"`).join(", ")}] to defineModel().`
    )
  }
  if (policy && (policy.module !== module || policy.resource !== name)) {
    throw new Error(`The policy for ${label} belongs to another resource`)
  }
  return value as ResourceHandler<Module, string>
}
