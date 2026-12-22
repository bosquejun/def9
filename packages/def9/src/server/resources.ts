import { z, ZodObject, type ZodType } from "zod"

import type { ResolvedTenant } from "../app/tenant.ts"
import type { AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import { entityTimestampFields } from "../contract/entity.ts"
import { AppError } from "../contract/errors.ts"
import { moduleSchema, type Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import {
  declaresPermission,
  type DeclaredPermission,
  type Permission,
} from "../contract/permissions.ts"
import {
  isResource,
  type Resource,
  type ResourceOperationName,
} from "../contract/resource.ts"
import {
  conditionsSchema,
  type Comparable,
  type Conditions,
} from "../data/conditions.ts"
import {
  ForeignKeyConflictError,
  UniqueConflictError,
} from "../data/conflicts.ts"
import { Page, type paginationInputSchema } from "../data/pagination.ts"
import type { Actor } from "./api.ts"
import type { Handler } from "./handlers.ts"
import { tenantColumn } from "./model.ts"
import { defineService, type UseService } from "./services.ts"

type Awaitable<Value> = Value | Promise<Value>
type Operations<Definition extends Module> =
  Definition["contract"]["operations"]

export type ResourceName<Definition extends Module> = {
  [Name in keyof Operations<Definition>]: Operations<Definition>[Name] extends {
    kind: "resource"
  }
    ? Name
    : never
}[keyof Operations<Definition>] &
  string

type EntityOf<Definition extends Module, Name extends string> = Extract<
  Operations<Definition>[Name],
  Resource
>["entity"]

type PolicyContext<Definition extends Module, Name extends string> = {
  authUser: "public" extends Operations<Definition>[Name]["auth"]
    ? AuthUser | null
    : AuthUser
  actor: "public" extends Operations<Definition>[Name]["auth"]
    ? Actor | null
    : Actor
  /** Resolves the module's services, for rules that depend on other rows. */
  use: UseService<Definition>
  /** Whether the caller holds one of this module's permissions. */
  can(
    permission: DeclaredPermission<
      NonNullable<Definition["contract"]["permissions"]>
    >
  ): Promise<boolean>
}

/** True for every row, false for none, or the field values a row must have. */
type Scope<Row> =
  | boolean
  | {
      [Field in keyof Row]?:
        Comparable<Row[Field]> | readonly Comparable<Row[Field]>[]
    }
type RowRule<Definition extends Module, Name extends string> = (
  context: PolicyContext<Definition, Name> & {
    row: z.output<EntityOf<Definition, Name>>
  }
) => Awaitable<boolean>

export interface PolicyRules<Definition extends Module, Name extends string> {
  /** Limits the rows every operation except create can reach. Other rows are `NOT_FOUND`. */
  scope?(
    context: PolicyContext<Definition, Name>
  ): Awaitable<Scope<z.output<EntityOf<Definition, Name>>>>
  /** Decides per row within the scope. False answers `FORBIDDEN`. */
  can?: {
    update?: RowRule<Definition, Name>
    remove?: RowRule<Definition, Name>
  }
}

export interface ResourcePolicy<
  Definition extends Module = Module,
  Name extends string = string,
> {
  readonly module: Definition
  readonly resource: Name
  readonly rules: PolicyRules<Definition, Name>
}

/** The server side of a resource: the model that stores it and its ownership policy. */
export type ResourceHandler<Definition extends Module, Name extends string> = {
  model: {
    module: Definition
    table: string
    primaryKey: { column: "id"; prefix?: string }
    schema: ZodObject & { shape: EntityOf<Definition, Name>["shape"] }
    createId?(): string
  }
  policy?: ResourcePolicy<Definition, Name>
}

const rule = z
  .custom<(context: never) => unknown>(
    (value) => typeof value === "function",
    "Expected a function"
  )
  .optional()
const policyRulesSchema = z
  .strictObject({
    scope: rule.describe("Limits the rows the operations can reach."),
    can: z
      .strictObject({ update: rule, remove: rule })
      .optional()
      .describe("Decides whether a caller may change a row within the scope."),
  })
  .describe("Ownership rules for a resource's rows.")

function findResource(module: Module, name: string) {
  const { operations } = module.contract
  const entry = Object.hasOwn(operations, name) ? operations[name] : undefined
  if (!entry || !isResource(entry)) {
    throw new Error(`Module ${module.id} has no resource named ${name}`)
  }
  return entry
}

/**
 * Declares who can reach and change a resource's rows. Pass it to
 * `defineHandlers()` next to the resource's model.
 */
export function defineResourcePolicy<
  const Definition extends Module,
  const Name extends ResourceName<Definition>,
>(
  module: Definition,
  resource: Name,
  rules: PolicyRules<NoInfer<Definition>, NoInfer<Name>>
): ResourcePolicy<Definition, Name> {
  moduleSchema.parse(module)
  findResource(module, resource)
  policyRulesSchema.parse(rules)
  return Object.freeze({ module, resource, rules })
}

const registrationSchema = z.strictObject({
  model: z.looseObject({
    module: z.unknown(),
    table: z.string(),
    primaryKey: z.looseObject({ column: z.literal("id") }),
    schema: z.instanceof(ZodObject),
    tenant: z.boolean().optional(),
  }),
  policy: z
    .strictObject({
      module: z.unknown(),
      resource: z.string(),
      rules: policyRulesSchema,
    })
    .optional(),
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
      `Expected { model, policy? } as the handler for resource ${label}: ${z.prettifyError(result.error)}`
    )
  }
  const { model, policy } = result.data
  if (model.module !== module) {
    throw new Error(`The model for ${label} belongs to another module`)
  }
  for (const field of Object.keys(resource.entity.shape)) {
    if (!Object.hasOwn(model.schema.shape, field)) {
      throw new Error(`The model for ${label} has no ${field} column`)
    }
  }
  // With "optional", a call that names no tenant would reach the model and throw.
  const scopes = Object.values(resource.operations).map((op) => op.tenant)
  if (model.tenant && scopes.some((scope) => scope !== "required")) {
    throw new Error(
      `The model for ${label} belongs to a tenant, so every call needs one. Set tenant: "required" in the resource's defineContract(), or remove tenant: true from the model.`
    )
  }
  checkCreate(label, resource, model)
  if (policy && (policy.module !== module || policy.resource !== name)) {
    throw new Error(`The policy for ${label} belongs to another resource`)
  }
  return value as ResourceHandler<Module, string>
}

/** Thrown when a policy refuses a change. The runner answers `FORBIDDEN`. */
export class PolicyDenied extends Error {}

type HandlerContext = Parameters<Handler<Operation>>[0]
type CheckPermission = (
  user: AuthUser | null,
  permission: string,
  tenant?: ResolvedTenant
) => Promise<boolean>
type Row = Record<string, unknown> & { id: string }
type Filter = { where: Conditions }

/** The model calls generated handlers make, for an entity known only at runtime. */
type RowAccess = {
  findById(
    id: string,
    options: { select: readonly string[]; where?: Conditions }
  ): Promise<Row | null>
  findMany(options: Filter & { select: readonly string[] }): Promise<Row[]>
  findMany(
    options: Filter & {
      select: readonly string[]
      orderBy: readonly [readonly [string, "asc" | "desc"]]
      pagination: z.output<typeof paginationInputSchema>
    }
  ): Promise<Page<Row[]>>
  create(values: Record<string, unknown>): Promise<Row>
  update(
    id: string,
    values: Record<string, unknown>,
    options: Filter
  ): Promise<boolean>
  delete(id: string, options: Filter): Promise<boolean>
}

const notFound = () => new AppError("NOT_FOUND", "Resource not found")

/** Resolves a policy's scope to row conditions, or null when it allows no rows. */
function scopeConditions(label: string, scope: unknown): Conditions | null {
  if (scope === true) return []
  if (scope === false) return null
  const entries = Object.entries(z.record(z.string(), z.unknown()).parse(scope))
  if (!entries.length) {
    throw new Error(
      `The scope of ${label} has no fields. Return true to allow every row.`
    )
  }
  if (entries.some(([, value]) => Array.isArray(value) && !value.length)) {
    return null
  }
  // An undefined or null value fails here instead of widening the scope.
  return conditionsSchema.parse(entries)
}

/** Builds the handlers for a resource's generated operations, keyed by full name. */
export function createResourceHandlers(
  module: Module,
  name: string,
  { model, policy }: ResourceHandler<Module, string>,
  checkPermission: CheckPermission,
  logger: Logger
) {
  const label = `${module.id}.${name}`
  const resource = findResource(module, name)
  const { entity, ownedBy, operations } = resource
  const fields = Object.keys(entity.shape)
  const rows = defineService(module, {
    setup: ({ model: access }) => access(model) as unknown as RowAccess,
  })
  const rules = policy?.rules
  if (
    !policy &&
    typeof resource.auth === "string" &&
    (operations.update || operations.remove)
  ) {
    logger.warn(
      `Def9: ${resource.auth === "public" ? "anyone" : "every signed-in user"} can change every row of ${label}. Add a policy with defineResourcePolicy(), or require a permission.`
    )
  }

  function policyContext({ authUser, actor, use, tenant }: HandlerContext) {
    return {
      // Operations that aren't public always have a caller.
      authUser: authUser as AuthUser,
      actor: actor as Actor,
      use,
      async can(permission: Permission) {
        if (!declaresPermission(module.contract.permissions, permission)) {
          throw new Error(`Unknown module permission "${permission.name}"`)
        }
        return checkPermission(authUser, permission.name, tenant)
      },
    }
  }

  async function reachable(context: HandlerContext) {
    if (!rules?.scope) return []
    return scopeConditions(label, await rules.scope(policyContext(context)))
  }

  /** Turns a write the database refused into an error the operation declares. */
  async function attempt<Result>(
    reference: "INVALID_REFERENCE" | "IN_USE",
    write: () => Promise<Result>
  ) {
    try {
      return await write()
    } catch (error) {
      if (error instanceof UniqueConflictError) {
        // Callers never learn the names of server-only columns.
        const shown = error.columns.filter((name) => fields.includes(name))
        throw new AppError("ALREADY_EXISTS", error.message, { fields: shown })
      }
      if (error instanceof ForeignKeyConflictError) {
        throw new AppError(reference, error.message)
      }
      throw error
    }
  }

  const validId = (id: string) => entity.shape.id.safeParse(id).success

  async function findRow(context: HandlerContext, where: Conditions | null) {
    const { id } = context.input as { id: string }
    const row =
      where && validId(id)
        ? await context.use(rows).findById(id, { select: fields, where })
        : null
    if (!row) throw notFound()
    return row
  }

  /** Finds the row to change and applies the policy's rule for it. */
  async function findChangeable(
    context: HandlerContext,
    change: "update" | "remove"
  ) {
    const where = await reachable(context)
    const row = await findRow(context, where)
    const allowed = rules?.can?.[change]
    if (allowed && (await allowed({ ...policyContext(context), row })) !== true)
      throw new PolicyDenied(`${label}.${change}`)
    // The write repeats the scope, in case the row moved out of it meanwhile.
    return { id: row.id, where: where ?? [] }
  }

  const handlers: Record<
    ResourceOperationName,
    (context: HandlerContext) => Promise<unknown>
  > = {
    async list(context) {
      const { pagination } = context.input as {
        pagination: z.output<typeof paginationInputSchema>
      }
      const where = await reachable(context)
      if (!where) return new Page([], { nextCursor: null, hasMore: false })
      return context.use(rows).findMany({
        select: fields,
        where,
        orderBy: [["createdAt", "desc"]],
        pagination,
      })
    },
    async get(context) {
      return findRow(context, await reachable(context))
    },
    async getMany(context) {
      const { ids } = context.input as { ids: string[] }
      const where = await reachable(context)
      const valid = [...new Set(ids)].filter(validId)
      if (!where || !valid.length) return []
      const found = await context.use(rows).findMany({
        select: fields,
        where: [["id", valid], ...where],
      })
      const byId = new Map(found.map((row) => [row.id, row]))
      return valid.flatMap((id) => byId.get(id) ?? [])
    },
    create(context) {
      const values = context.input as Record<string, unknown>
      return attempt("INVALID_REFERENCE", () =>
        context.use(rows).create({
          ...values,
          ...(ownedBy === undefined ? {} : { [ownedBy]: context.authUser?.id }),
        })
      )
    },
    async update(context) {
      const { id: _, ...values } = context.input as Row
      const { id, where } = await findChangeable(context, "update")
      const access = context.use(rows)
      const row =
        (await attempt("INVALID_REFERENCE", () =>
          access.update(id, values, { where })
        )) && (await access.findById(id, { select: fields }))
      if (!row) throw notFound()
      return row
    },
    async remove(context) {
      const { id, where } = await findChangeable(context, "remove")
      const removed = await attempt("IN_USE", () =>
        context.use(rows).delete(id, { where })
      )
      if (!removed) throw notFound()
      return { id }
    },
  }

  return Object.keys(operations).map((operation) => {
    const key = operation as ResourceOperationName
    return [
      `${name}.${operation}`,
      {
        // Each operation's output schema validates what its handler returns.
        handler: handlers[key] as Handler<Operation>,
        policyCanDeny:
          (key === "update" || key === "remove") &&
          rules?.can?.[key] !== undefined,
      },
    ] as const
  })
}
