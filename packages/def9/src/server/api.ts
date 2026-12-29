import { z } from "zod"

import { unreachableModule } from "../app/additions.ts"
import { tenantErrors, type ResolvedTenant } from "../app/tenant.ts"
import { authUserSchema, systemUserId, type AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import type { SessionEffect } from "../app/session.ts"
import type {
  ContractErrors,
  InputArguments,
  OperationErrors,
  OperationMeta,
  OperationReference,
  PageMeta,
} from "../contract/calls.ts"
import { Def9Error, type ErrorKind } from "../contract/errors.ts"
import type { Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import { isResource } from "../contract/resource.ts"
import type { ServiceResolver } from "./services.ts"
import type { RegisteredJob } from "../jobs/queue.ts"
import { idempotencyErrors } from "../idempotency/rules.ts"

/** A successful invocation, with any session cookie change the handler requested. */
export type InvokeSuccess = {
  readonly kind: "success"
  readonly data: unknown
  readonly meta?: PageMeta
  readonly session?: SessionEffect
}

export type InvokeResult = (
  | InvokeSuccess
  | {
      readonly kind:
        | "not_found"
        | "unauthenticated"
        | "forbidden"
        | "tenant_required"
        | "tenant_not_found"
        | "idempotency_not_supported"
        | "idempotency_key_invalid"
        | "idempotency_key_reused"
        | "request_in_progress"
    }
  | {
      /** A request with an idempotency key failed unexpectedly, or never answered. */
      readonly kind: "outcome_unknown"
      /** Whether a transaction of the request was stored, or null when the database couldn't tell. */
      readonly saved: boolean | null
      /** What the handler threw, for the request that ran it. Never show it to the caller. */
      readonly cause?: unknown
    }
  | { readonly kind: "rate_limited"; readonly retryAfterMs: number }
  | {
      /** The function that fills a gap threw, or returned what the gap's output schema refused. */
      readonly kind: "gap_failed"
      /** The gap's full name, such as `billing.resolveCustomer`. */
      readonly gap: string
    }
  | {
      /** An extension's code failed before the operation, which never ran. */
      readonly kind: "extension_failed"
      /** The addition's full name, such as `plan-limits.memberLimit`. */
      readonly extension: string
    }
  | {
      /** An extension refused the operation, which never ran. */
      readonly kind: "extension_refused"
      /** The addition's full name, such as `plan-limits.memberLimit`. */
      readonly extension: string
      /** Why, in words for the caller. */
      readonly reason: string
    }
  | {
      readonly kind: "invalid_input"
      readonly issues: z.core.$ZodIssue[]
    }
  | {
      readonly kind: "operation_error"
      readonly code: string
      readonly message: string
      readonly errorKind: ErrorKind
      readonly details?: unknown
    }
) & {
  /** Set on the stored answer to an earlier request with the same idempotency key. */
  readonly replayed?: true
}

/** Who an operation runs as. The system actor carries the reason the app gave for acting. */
export type Actor =
  | { readonly kind: "user"; readonly id: string }
  | { readonly kind: "service"; readonly id: string }
  | { readonly kind: "system"; readonly reason: string }

/** A resolved caller and the request it belongs to, passed on to nested calls. */
export type InvocationContext = {
  readonly authUser: AuthUser | null
  readonly actor: Actor | null
  readonly requestId?: string
  /** The session token the caller's cookie carried. */
  readonly token?: string
  /** The IP address the request came from. */
  readonly ip?: string
  /** The caller's User-Agent header. */
  readonly userAgent?: string
  /** The tenant ID the caller named, before the tenant provider checks it. */
  readonly requestedTenant?: string
  /** The tenant an enclosing operation already resolved, which nested calls keep. */
  readonly tenant?: ResolvedTenant
  /** The additions whose code is making this call, by full name. They don't run again for it. */
  readonly inside?: readonly string[]
}

export function userContext(authUser: AuthUser | null) {
  return {
    authUser,
    actor: authUser
      ? Object.freeze({ kind: authUser.principal ?? "user", id: authUser.id })
      : null,
  } satisfies InvocationContext
}

const systemReasonSchema = z
  .string()
  .trim()
  .min(1, "Expected a reason for acting as the system")

export function systemContext(reason: string): InvocationContext {
  return {
    authUser: { id: systemUserId },
    actor: Object.freeze({
      kind: "system",
      reason: systemReasonSchema.parse(reason),
    }),
  }
}

/** Runner capabilities that stay inside the core. */
type RunnerInternals = {
  readonly module: Module
  readonly services: ServiceResolver
  /** The module's registered jobs, ready to run as the system. */
  readonly jobs: readonly RegisteredJob[]
  execute(
    name: string,
    input: unknown,
    context: InvocationContext
  ): Promise<InvokeResult>
}

const runnerInternals = new WeakMap<object, RunnerInternals>()

export function registerRunner(runner: object, internals: RunnerInternals) {
  runnerInternals.set(runner, internals)
}

export function internalsOf(runner: object) {
  const internals = runnerInternals.get(runner)
  if (!internals) throw new Error("Expected a module runner built by Def9")
  return internals
}

type OperationCall<Definition extends Operation, Errors> = ((
  ...input: InputArguments<Definition>
) => Promise<{
  readonly data: z.output<Definition["output"]>
  readonly meta: OperationMeta<Definition>
}>) &
  OperationReference<OperationErrors<Definition, Errors>>

/**
 * A module's operations, called in process. Each call checks access, validates
 * input and output, and throws a `Def9Error` when the operation fails.
 */
export type ModuleApi<Definition extends Module> = {
  readonly [Name in keyof Definition["contract"]["operations"]]: EntryApi<
    Definition["contract"]["operations"][Name],
    ContractErrors<Definition["contract"]>
  >
}

type EntryApi<Entry, Errors> = Entry extends {
  kind: "resource"
  operations: infer Calls
}
  ? {
      readonly [Name in keyof Calls]: Calls[Name] extends Operation
        ? OperationCall<Calls[Name], Errors>
        : never
    }
  : Entry extends Operation
    ? OperationCall<Entry, Errors>
    : never

/** The operations of a module that anyone may call, signed in or not. */
export type PublicApi<Definition extends Module> = {
  readonly [
    Name in keyof ModuleApi<Definition> as Definition["contract"]["operations"][Name] extends {
      auth: "public"
    }
      ? Name
      : never
  ]: ModuleApi<Definition>[Name]
}

/** Returns another installed module's operations, called as the current actor. */
export type UseApi = <Definition extends Module>(
  module: Definition
) => ModuleApi<Definition>

/** Selects who calls a module's operations outside a request. */
export type ActorApi<Definition extends Module> = {
  /**
   * Calls the operations open to everyone, as nobody. The answer never depends
   * on who asked, so it is safe to share.
   */
  asPublic(): PublicApi<Definition>
  /** Calls operations as a user that trusted server code has already resolved. */
  as(user: AuthUser): ModuleApi<Definition>
  /** Calls operations as the app itself. Permission checks still apply, to the user ID `system`. */
  asSystem(reason: string): ModuleApi<Definition>
}

function toError(
  operation: string,
  result: Exclude<InvokeResult, InvokeSuccess>
) {
  switch (result.kind) {
    case "invalid_input":
      return new Def9Error({
        code: "VALIDATION_FAILED",
        kind: "bad_request",
        message: "Invalid input",
        details: {
          issues: result.issues.map(({ code, path, message }) => ({
            code,
            path,
            message,
          })),
        },
        operation,
      })
    case "unauthenticated":
      return new Def9Error({
        code: "UNAUTHENTICATED",
        kind: "unauthenticated",
        message: "Authentication required",
        operation,
      })
    case "forbidden":
      return new Def9Error({
        code: "FORBIDDEN",
        kind: "forbidden",
        message: "Permission denied",
        operation,
      })
    case "rate_limited":
      return new Def9Error({
        code: "RATE_LIMITED",
        kind: "rate_limited",
        message: "Too many requests. Try again later.",
        retryAfterSeconds: Math.max(Math.ceil(result.retryAfterMs / 1000), 1),
        operation,
      })
    case "gap_failed":
      return new Def9Error({
        code: "GAP_FAILED",
        kind: "internal",
        message: "The app couldn't supply something the module asked for",
        details: { gap: result.gap },
        operation,
      })
    case "extension_failed":
      return new Def9Error({
        code: "EXTENSION_FAILED",
        kind: "internal",
        message: "An extension the app configured failed",
        details: { extension: result.extension },
        operation,
      })
    case "extension_refused":
      return new Def9Error({
        code: "EXTENSION_REFUSED",
        kind: "forbidden",
        message: result.reason,
        details: { extension: result.extension },
        operation,
      })
    case "tenant_required":
    case "tenant_not_found":
      return new Def9Error({ ...tenantErrors[result.kind], operation })
    case "idempotency_not_supported":
    case "idempotency_key_invalid":
    case "idempotency_key_reused":
    case "request_in_progress":
      return new Def9Error({ ...idempotencyErrors[result.kind], operation })
    case "outcome_unknown":
      return new Def9Error({
        ...idempotencyErrors.outcome_unknown,
        details: { saved: result.saved },
        operation,
        cause: result.cause,
      })
    case "not_found":
      return new Error(
        `The installed module has no operation ${operation}. The copy this code imports has it, so the two come from different versions. Install a single version of its package.`
      )
    case "operation_error":
      return new Def9Error({
        code: result.code,
        kind: result.errorKind,
        message: result.message,
        details: result.details,
        operation,
      })
  }
}

/**
 * Finds the installed module that shares an ID with the given one. A bundler
 * can load an app's own module twice, so the objects may differ.
 */
export function installedRunner<Runner extends object>(
  module: Module,
  runners: Iterable<Runner>
) {
  const installed = Array.from(runners)
  const runner = installed.find(
    (candidate) => internalsOf(candidate).module.id === module.id
  )
  if (!runner) {
    throw new Error(
      unreachableModule(
        module,
        installed.map((candidate) => internalsOf(candidate).module)
      )
    )
  }
  return runner
}

/** Gives a module's operations the shape callers use, each running `call` with its name. */
export function bindOperations<Definition extends Module>(
  module: Definition,
  call: (
    name: string,
    input: unknown
  ) => Promise<{ data: unknown; meta: PageMeta | null }>
): ModuleApi<Definition> {
  const bind = (name: string) =>
    Object.freeze(
      Object.assign(async (input: unknown = {}) => call(name, input), {
        operation: `${module.id}.${name}`,
      })
    )
  const calls = Object.entries(module.contract.operations).map(
    ([name, entry]) => [
      name,
      isResource(entry)
        ? Object.freeze(
            Object.fromEntries(
              Object.keys(entry.operations).map((operation) => [
                operation,
                bind(`${name}.${operation}`),
              ])
            )
          )
        : bind(name),
    ]
  )
  // Each operation's schemas establish the specific call signature.
  return Object.freeze(Object.fromEntries(calls)) as ModuleApi<Definition>
}

/** Turns an invocation into what in-process callers get: the result, or a thrown error. */
export function unwrapResult(
  operation: string,
  result: InvokeResult,
  onSession?: (effect: SessionEffect) => void
) {
  if (result.kind !== "success") throw toError(operation, result)
  if (result.session !== undefined) onSession?.(result.session)
  return { data: result.data, meta: result.meta ?? null }
}

/** Binds a module's operations to a caller. */
export function createModuleApi<Definition extends Module>(
  module: Definition,
  runners: Iterable<object>,
  context: InvocationContext,
  onSession?: (effect: SessionEffect) => void
): ModuleApi<Definition> {
  const { execute } = internalsOf(installedRunner(module, runners))
  return bindOperations(module, async (name, input) =>
    unwrapResult(
      `${module.id}.${name}`,
      await execute(name, input, context),
      onSession
    )
  )
}

/** Offers a module's operations outside a request, where the caller must name an actor. */
export function createActorApi<Definition extends Module>(
  module: Definition,
  runners: Iterable<object>
): ActorApi<Definition> {
  return Object.freeze({
    // Only the types leave the other operations out. Calling one as nobody
    // fails its access check.
    asPublic: () =>
      createModuleApi(
        module,
        runners,
        userContext(null)
      ) as unknown as PublicApi<Definition>,
    as: (user: AuthUser) =>
      createModuleApi(module, runners, userContext(authUserSchema.parse(user))),
    asSystem: (reason: string) =>
      createModuleApi(module, runners, systemContext(reason)),
  })
}

/** Log fields that record which service acted, or why the system did. */
export function actorLogFields(
  actor: Actor | null
): Parameters<Logger["child"]>[0] {
  if (actor?.kind === "service") return { actor: "service", actorId: actor.id }
  return actor?.kind === "system"
    ? { actor: "system", reason: actor.reason }
    : {}
}
