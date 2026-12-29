import { z } from "zod"

import type { ResolvedTenant } from "../app/tenant.ts"
import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import type { ErrorDetails } from "../contract/errors.ts"
import type { GapDefaults } from "../contract/gaps.ts"
import { isJob, type JobDefinition } from "../jobs/definition.ts"
import type { Page } from "../data/pagination.ts"
import type { AppSetup, DatabaseProvider } from "../app/providers.ts"
import { serverModuleSchema, type ServerModule } from "../app/config.ts"
import { moduleSchema, type Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import type { CallerOf } from "../contract/permissions.ts"
import { isResource } from "../contract/resource.ts"
import { parseAdditionHandlers, type AdditionHandlers } from "./additions.ts"
import type { Actor, UseApi } from "./api.ts"
import type { UserAccess } from "./grants.ts"
import {
  parseResourceHandler,
  type ResourceHandler,
} from "./resources/index.ts"
import type { UseService } from "./services.ts"

type HandlerResult<Definition extends Operation> = Definition extends {
  paginate: true
}
  ? Page<z.input<Definition["output"]>>
  : z.input<Definition["output"]>

type DeclaredErrorCode<Definition extends Operation> =
  "errors" extends keyof Definition
    ? NonNullable<Definition["errors"]>[number]
    : never

export type Handler<
  DefinitionOperation extends Operation,
  Definition extends Module = Module,
> = (context: {
  input: z.output<DefinitionOperation["input"]>
  /** Structured logger scoped to this operation and its request, when available. */
  logger: Logger
  use: UseService<Definition>
  /** Effective grants for this operation's caller and resolved tenant. */
  grantedPermissions(): Promise<string[]>
  /**
   * Whether the caller may give these roles to someone, or take them away, in
   * the operation's tenant. Check it before changing who holds a role, so
   * nobody can hand out more access than they have.
   */
  canGrantRoles(roles: readonly string[]): Promise<boolean>
  /**
   * What someone else may do now, by user ID, app-wide or with the roles they
   * hold in a tenant. Check it before completing what they started earlier,
   * such as an invite they made, since they may have lost access.
   */
  accessOf(userId: string, tenant?: ResolvedTenant): UserAccess
  /**
   * Whether an invite to a tenant, such as an organization, would still work.
   * Asking doesn't use it up. Always false in an app without tenants.
   */
  isInvited(invite: string): Promise<boolean>
  /**
   * Takes someone out of every tenant, such as an organization, before their
   * account is removed. Throws `IN_USE` with the reason when they can't leave
   * one, such as its only owner, and then changes nothing.
   */
  leaveTenants(userId: string): Promise<void>
  /**
   * Whether any installed module keeps data in a tenant, by the tenant's ID.
   * For the module that provides tenants, such as to offer data from before
   * the app had any.
   */
  tenantHasData(tenant: string): Promise<boolean>
  /** Calls another installed module's operations as this operation's actor. */
  api: UseApi
  /** Who the operation runs as, or null for an anonymous caller. */
  actor: CallerOf<DefinitionOperation["auth"], Actor>
  error<Code extends DeclaredErrorCode<DefinitionOperation>>(
    code: Code,
    ...details: ErrorDetails<Definition["contract"]["errors"], Code>
  ): Error
  /** The IP address the request came from, when the host passes it. */
  ip: string | undefined
  /** The caller's User-Agent header, when the host passes it. */
  userAgent: string | undefined
  /**
   * The tenant the operation runs in, such as an organization, when it
   * declares `tenant`. The default tenant in an app without a tenant provider.
   */
  tenant: ResolvedTenant | undefined
  authUser: CallerOf<DefinitionOperation["auth"], AuthUser>
  /** The caller's session cookie, and the transport-neutral way to set or clear it. */
  session: {
    /** The session token the caller sent in its cookie, if any. */
    readonly token: string | undefined
    /** Asks the transport to store this session token, such as in an HTTP-only cookie. */
    set(token: string, options: { expiresAt: string }): void
    /** Asks the transport to remove the session cookie. */
    clear(): void
  }
}) =>
  | HandlerResult<DefinitionOperation>
  | Promise<HandlerResult<DefinitionOperation>>

export type Handlers<Definition extends Module> = {
  [
    Name in keyof Definition["contract"]["operations"]
  ]?: Definition["contract"]["operations"][Name] extends infer Entry
    ? Entry extends { kind: "resource" }
      ? ResourceHandler<Definition, Extract<Name, string>>
      : Entry extends Operation
        ? Handler<Entry, Definition>
        : never
    : never
}

const handlerSchema = z
  .custom<Handler<Operation>>(
    (value) => typeof value === "function",
    "Expected a handler function"
  )
  .describe("Server function that implements one declared operation.")

function handlersSchema(operations: Module["contract"]["operations"]) {
  const operationName = z
    .string()
    .refine(
      (name) => Object.hasOwn(operations, name),
      "Expected a declared operation name"
    )
  return z
    .record(operationName, z.unknown())
    .describe(
      "Server handlers and resource models keyed by the operation names in the module contract."
    )
}

export type HandlerEntry =
  | { kind: "operation"; handler: Handler<Operation> }
  | { kind: "resource"; resource: ResourceHandler<Module, string> }

/** Checks each handler against its contract entry: a function, or a resource's model and policy. */
export function parseHandlers(module: Module, handlers: unknown) {
  const { operations } = module.contract
  const entries = Object.entries(handlersSchema(operations).parse(handlers))
  return entries.map(([name, value]): [string, HandlerEntry] => [
    name,
    isResource(operations[name])
      ? {
          kind: "resource",
          resource: parseResourceHandler(module, name, value),
        }
      : { kind: "operation", handler: handlerSchema.parse(value) },
  ])
}

/** Checks a module's defaults for its gaps: declared names and functions. */
export function parseGapDefaults(module: Module, defaults: unknown) {
  const gaps = module.contract.gaps ?? {}
  return z
    .record(
      z
        .string()
        .refine(
          (name) => Object.hasOwn(gaps, name),
          `Expected a gap that ${module.id}'s contract declares`
        ),
      z.custom<(...args: never[]) => unknown>(
        (value) => typeof value === "function",
        "Expected a function that fills the gap"
      )
    )
    .describe(
      "Implementations used when the app doesn't fill the gap, keyed by its name."
    )
    .parse(defaults ?? {})
}

/** Checks a module's jobs: names, and jobs defined for this module. */
export function parseJobs(module: Module, jobs: unknown) {
  return z
    .record(
      z.string().regex(/^[a-z][A-Za-z0-9]*$/, "Name jobs in camelCase"),
      z.custom<JobDefinition>(
        (value) => isJob(value) && value.module === module,
        `Expected a job from defineJob(${module.id}, ...)`
      )
    )
    .describe(
      "The module's jobs from defineJob(), keyed by a name that never changes."
    )
    .parse(jobs ?? {})
}

/**
 * Implements declared operations with handler input and return types inferred
 * from their Zod schemas. `options.gaps` supplies the module's defaults for
 * its gaps, used when the app doesn't fill them. `options.jobs` registers the
 * module's jobs, keyed by a name stored with each queued run, so keep it
 * stable. `options.adds` holds the code for what the module adds to others,
 * keyed by the names in its definition.
 */
export function defineHandlers<const Definition extends Module>(
  module: Definition,
  handlers: Handlers<NoInfer<Definition>>,
  options: {
    gaps?: GapDefaults<NoInfer<Definition>>
    jobs?: Record<string, JobDefinition<NoInfer<Definition>, z.ZodType>>
    adds?: AdditionHandlers<NoInfer<Definition>>
  } = {}
) {
  moduleSchema.parse(module)
  // This checks operation names, callability, and resource models. Each
  // operation's schemas establish its specific handler signature.
  parseHandlers(module, handlers)
  parseGapDefaults(module, options.gaps)
  parseJobs(module, options.jobs)
  parseAdditionHandlers(module, options.adds)
  return {
    module,
    handlers: { ...handlers } as Handlers<Definition>,
    ...(options.gaps ? { gaps: { ...options.gaps } } : {}),
    ...(options.jobs ? { jobs: { ...options.jobs } } : {}),
    ...(options.adds ? { adds: { ...options.adds } } : {}),
  }
}

/** Installs a module with server options: the auth provider it supplies, a database override, or custom handler setup. */
export function defineServerModule<
  const Definition extends Module,
  const Database extends DatabaseProvider | undefined = undefined,
>(
  module: Definition,
  options: {
    database?: Database
    auth?: AuthProvider
    setup?: AppSetup<
      NoInfer<Database> extends DatabaseProvider
        ? Database
        : DatabaseProvider | undefined
    >
  }
): Omit<ServerModule, "module"> & { module: Definition } {
  const registration = { ...options, module }
  serverModuleSchema.parse(registration)
  return registration
}

export type HandlerGroup<Definition extends Module> = ReturnType<
  typeof defineHandlers<Definition>
>
