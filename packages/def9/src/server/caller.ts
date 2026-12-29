import {
  authUserSchema,
  type AuthCredentials,
  type AuthProvider,
  type AuthUser,
} from "../app/auth.ts"
import { readSessionToken, type SessionEffect } from "../app/session.ts"
import type { Module } from "../contract/module.ts"
import {
  bindOperations,
  installedRunner,
  internalsOf,
  unwrapResult,
  userContext,
  type ModuleApi,
} from "./api.ts"
import type { ModuleRunner } from "./runner.ts"

export type CallerOptions = {
  /** Receives the session cookie change an operation asked for. */
  onSession?: (effect: SessionEffect) => void
}

/** Whoever sent a request, resolved once for all the calls it makes. */
export type Caller = {
  /** Who they are, or null when they aren't signed in. */
  readonly user: AuthUser | null
  /**
   * A module's operations, called as them. Mutations count towards rate
   * limits, as they do over HTTP, so a form can't be used to guess passwords.
   * Queries don't.
   */
  api<Definition extends Module>(module: Definition): ModuleApi<Definition>
}

export async function resolveCaller(
  runners: readonly ModuleRunner[],
  auth: AuthProvider | undefined,
  credentials: AuthCredentials,
  { onSession }: CallerOptions = {}
): Promise<Caller> {
  const user = auth
    ? authUserSchema.nullable().parse(await auth.resolve(credentials))
    : null
  const context = {
    ...userContext(user),
    ip: credentials.ip,
    userAgent: credentials.userAgent,
    requestedTenant: credentials.tenant,
    token: readSessionToken(credentials.cookie, credentials.secure),
  }
  return Object.freeze({
    user,
    api<Definition extends Module>(module: Definition) {
      const runner = installedRunner(module, runners)
      const { execute } = internalsOf(runner)
      return bindOperations(module, async (name, input) =>
        unwrapResult(
          `${module.id}.${name}`,
          runner.operationMethod(name) === "GET"
            ? await execute(name, input, context)
            : await runner.invoke(name, input, { credentials }),
          onSession
        )
      )
    },
  })
}
