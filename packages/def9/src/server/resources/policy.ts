import { z } from "zod"

import type { AuthUser } from "../../app/auth.ts"
import type { Tenant } from "../../app/tenant.ts"
import { moduleSchema, type Module } from "../../contract/module.ts"
import type { DeclaredPermission } from "../../contract/permissions.ts"
import { isResource, type Resource } from "../../contract/resource.ts"
import type { Comparable } from "../../data/conditions.ts"
import type { Actor } from "../api.ts"
import type { UseService } from "../services.ts"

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

export type EntityOf<Definition extends Module, Name extends string> = Extract<
  Operations<Definition>[Name],
  Resource
>["entity"]

/** The owner's column when the entity leaves it out, so only the server sees it. */
export type PrivateOwner<
  Definition extends Module,
  Name extends string,
> = Operations<Definition>[Name] extends {
  entity: { shape: infer Shape }
  ownedBy?: infer Owner
}
  ? string extends Owner
    ? never
    : Exclude<Extract<Owner, string>, keyof Shape>
  : never

/** What a policy knows of a row: the entity's fields, and its owner. */
type PolicyRow<Definition extends Module, Name extends string> = z.output<
  EntityOf<Definition, Name>
> & {
  // The contract can't tell whether the model lets the column be null.
  [Column in PrivateOwner<Definition, Name>]: string | null
}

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
  /** The tenant the operation runs in, when the resource declares `tenant`. */
  tenant: Tenant | undefined
  /** Whether the caller may give these roles to someone, or take them away. */
  canGrantRoles(roles: readonly string[]): Promise<boolean>
  /**
   * Takes someone out of every tenant, such as an organization, before their
   * account is removed. Throws `IN_USE` with the reason when they can't leave
   * one, such as its only owner, and then changes nothing.
   */
  leaveTenants(userId: string): Promise<void>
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
    row: PolicyRow<Definition, Name>
  }
) => Awaitable<boolean>

export interface PolicyRules<Definition extends Module, Name extends string> {
  /** Limits the rows every operation except create can reach. Other rows are `NOT_FOUND`. */
  scope?(
    context: PolicyContext<Definition, Name>
  ): Awaitable<Scope<PolicyRow<Definition, Name>>>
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

const rule = z
  .custom<(context: never) => unknown>(
    (value) => typeof value === "function",
    "Expected a function"
  )
  .optional()
export const policyRulesSchema = z
  .strictObject({
    scope: rule.describe("Limits the rows the operations can reach."),
    can: z
      .strictObject({ update: rule, remove: rule })
      .optional()
      .describe("Decides whether a caller may change a row within the scope."),
  })
  .describe("Ownership rules for a resource's rows.")

/** The contract entry of a resource, by its name in the module. */
export function findResource(module: Module, name: string) {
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
