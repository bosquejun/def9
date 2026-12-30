import { z } from "zod"

import type { AuthUser } from "../../app/auth.ts"
import type { Logger } from "../../app/logger.ts"
import type { ResolvedTenant } from "../../app/tenant.ts"
import { AppError } from "../../contract/errors.ts"
import type { Module } from "../../contract/module.ts"
import type { Operation } from "../../contract/operations.ts"
import {
  declaresPermission,
  type Permission,
} from "../../contract/permissions.ts"
import type { ResourceOperationName } from "../../contract/resource.ts"
import { conditionsSchema, type Conditions } from "../../data/conditions.ts"
import {
  ForeignKeyConflictError,
  UniqueConflictError,
} from "../../data/conflicts.ts"
import { Page, type paginationInputSchema } from "../../data/pagination.ts"
import type { Actor } from "../api.ts"
import type { Handler } from "../handlers.ts"
import { defineService } from "../services.ts"
import { findResource } from "./policy.ts"
import type { ResourceHandler } from "./registration.ts"

/** Thrown when a policy refuses a change. The runner answers `FORBIDDEN`. */
export class PolicyDenied extends Error {}

type HandlerContext = Parameters<Handler<Operation>>[0]
type CheckPermission = (
  user: AuthUser | null,
  permission: Permission,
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
      search?: string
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
  { model, policy, afterRemove }: ResourceHandler<Module, string>,
  checkPermission: CheckPermission,
  logger: Logger
) {
  const label = `${module.id}.${name}`
  const resource = findResource(module, name)
  const { entity, ownedBy, operations } = resource
  const fields = Object.keys(entity.shape)
  // A policy's rules compare the owner, even when responses leave it out.
  const policyFields =
    ownedBy === undefined || fields.includes(ownedBy)
      ? fields
      : [...fields, ownedBy]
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

  function policyContext({
    authUser,
    actor,
    use,
    tenant,
    canGrantRoles,
    leaveTenants,
  }: HandlerContext) {
    return {
      // Operations that aren't public always have a caller.
      authUser: authUser as AuthUser,
      actor: actor as Actor,
      use,
      tenant,
      canGrantRoles,
      leaveTenants,
      async can(permission: Permission) {
        if (!declaresPermission(module.contract.permissions, permission)) {
          throw new Error(`Unknown module permission "${permission.name}"`)
        }
        return checkPermission(authUser, permission, tenant)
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

  async function findRow(
    context: HandlerContext,
    where: Conditions | null,
    select = fields
  ) {
    const { id } = context.input as { id: string }
    const row =
      where && validId(id)
        ? await context.use(rows).findById(id, { select, where })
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
    const row = await findRow(context, where, policyFields)
    const allowed = rules?.can?.[change]
    if (allowed && (await allowed({ ...policyContext(context), row })) !== true)
      throw new PolicyDenied(`${label}.${change}`)
    // The write repeats the scope, in case the row moved out of it meanwhile.
    return { id: row.id, row, where: where ?? [] }
  }

  const handlers: Record<
    ResourceOperationName,
    (context: HandlerContext) => Promise<unknown>
  > = {
    async list(context) {
      const { pagination, search } = context.input as {
        pagination: z.output<typeof paginationInputSchema>
        search?: string
      }
      const where = await reachable(context)
      if (!where) return new Page([], { nextCursor: null, hasMore: false })
      return context.use(rows).findMany({
        select: fields,
        where,
        ...(search && { search }),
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
      const { id, row, where } = await findChangeable(context, "remove")
      const removed = await attempt("IN_USE", () =>
        context.use(rows).delete(id, { where })
      )
      if (!removed) throw notFound()
      await afterRemove?.({ row: row as never, use: context.use })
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
