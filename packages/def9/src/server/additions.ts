import { z } from "zod"

import type { AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import type { HandlerRegistration } from "../app/providers.ts"
import type { ResolvedTenant } from "../app/tenant.ts"
import type { Addition } from "../contract/additions.ts"
import type { Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import {
  actorLogFields,
  createModuleApi,
  internalsOf,
  type Actor,
  type InvocationContext,
  type InvokeResult,
  type UseApi,
} from "./api.ts"
import type { UseService } from "./services.ts"

/** What the code of a `before()` addition receives. */
export type BeforeContext<
  Target extends Operation = Operation,
  Definition extends Module = Module,
> = {
  /** A copy of the operation's input, once its schema accepted it. Changing the copy changes nothing. */
  input: z.output<Target["input"]>
  /**
   * Stops the operation, which answers `EXTENSION_REFUSED` with this reason.
   * Write the reason for the caller. It throws, so nothing after it runs, and
   * the refusal stands even if your code catches that.
   */
  refuse(reason: string): never
  /** The extension's own services. */
  use: UseService<Definition>
  /** Calls installed modules as the operation's caller, in its tenant. */
  api: UseApi
  logger: Logger
  authUser: "public" extends Target["auth"] ? AuthUser | null : AuthUser
  /** Who the operation runs as, or null for an anonymous caller. */
  actor: "public" extends Target["auth"] ? Actor | null : Actor
  /** The tenant the operation runs in, such as an organization, when it declares `tenant`. */
  tenant: ResolvedTenant | undefined
}

/** The code for each of a module's additions, keyed by its name in the definition. */
export type AdditionHandlers<Definition extends Module> =
  // A module whose type says nothing about its additions may have any.
  Module extends Definition
    ? Record<string, (context: never) => void | Promise<void>>
    : Definition extends { adds: infer Adds extends object }
      ? {
          [Name in keyof Adds]: Adds[Name] extends Addition<infer Target>
            ? (
                context: BeforeContext<Target, Definition>
              ) => void | Promise<void>
            : never
        }
      : Record<string, never>

type BeforeHandler = (context: BeforeContext) => void | Promise<void>

/** Checks the code for a module's additions: declared names and functions. */
export function parseAdditionHandlers(module: Module, adds: unknown) {
  const declared = module.adds ?? {}
  return z
    .record(
      z
        .string()
        .refine(
          (name) => Object.hasOwn(declared, name),
          `Expected an addition that ${module.id} declares in defineModule({ adds })`
        ),
      z.custom<BeforeHandler>(
        (value) => typeof value === "function",
        "Expected a function that runs before the operation"
      )
    )
    .describe(
      "The code for what the module adds to others, keyed by the names in its definition."
    )
    .parse(adds ?? {})
}

/** What an operation passes to the steps before it. */
type StepCall = Readonly<{
  input: unknown
  /** The caller and request, with the tenant that nested calls keep. */
  context: InvocationContext
  /** The tenant the operation itself runs in. */
  tenant: ResolvedTenant | undefined
}>

/** An extension's code before one operation. */
export type Step = Readonly<{
  /** The addition's full name, such as `plan-limits.memberLimit`. */
  name: string
  /** Resolves with the reason when the extension refuses. */
  run: (call: StepCall) => Promise<string | undefined>
}>

const reasonSchema = z
  .string()
  .refine(
    (reason) => reason.trim().length > 0,
    "Expected a reason that tells the caller why"
  )

/** The code for a module's additions, from all of its handler groups. */
function additionHandlers(
  module: Module,
  groups: readonly HandlerRegistration[]
) {
  const handlers = new Map<string, BeforeHandler>()
  for (const { adds } of groups) {
    for (const [name, handler] of Object.entries(
      parseAdditionHandlers(module, adds)
    )) {
      if (handlers.has(name)) {
        throw new Error(`Duplicate handler for ${module.id}.adds.${name}`)
      }
      handlers.set(name, handler)
    }
  }
  return handlers
}

/**
 * Finds what runs before each operation, by the operation's full name. Steps
 * keep the order in which the app lists the modules that add them.
 */
export function collectSteps(
  runners: readonly { readonly logger: Logger }[],
  groupsOf: (module: Module) => readonly HandlerRegistration[],
  additionsOf: (module: Module) => readonly (readonly [string, Addition])[]
) {
  const steps = new Map<string, Step[]>()
  for (const runner of runners) {
    const { module, services } = internalsOf(runner)
    const handlers = additionHandlers(module, groupsOf(module))
    for (const [key, { module: target, operation }] of additionsOf(module)) {
      const handler = handlers.get(key)
      if (!handler) {
        throw new Error(`Missing handler for ${module.id}.adds.${key}`)
      }
      const name = `${module.id}.${key}`
      const place = `${target.id}.${operation}`
      const step: Step = {
        name,
        async run({ input, context, tenant }) {
          const { actor, authUser, requestId } = context
          const logger = runner.logger.child({
            addition: key,
            before: place,
            ...(requestId === undefined ? {} : { requestId }),
            ...actorLogFields(actor),
          })
          const inside = [...(context.inside ?? []), name]
          const api: UseApi = (module) =>
            createModuleApi(module, runners, { ...context, inside })
          let refusal: { reason: unknown } | undefined
          try {
            await handler({
              // A step can't change what the operation or another step gets.
              input: structuredClone(input),
              refuse(reason) {
                refusal = { reason }
                throw new Error(`${name} refused ${place}: ${reason}`)
              },
              use: services(logger, api, tenant),
              api,
              logger,
              // The operation's access level establishes whether these can be null.
              authUser: authUser as AuthUser,
              actor: actor as Actor,
              tenant,
            })
          } catch (failure) {
            if (!refusal) throw failure
          }
          // Checked here, where the step can't catch what's wrong with it.
          return refusal && reasonSchema.parse(refusal.reason)
        },
      }
      const added = steps.get(place)
      if (added) added.push(step)
      else steps.set(place, [step])
    }
  }
  return steps
}

/**
 * Runs the steps before an operation, one after the other, until one refuses
 * or fails. The operation may run when nothing comes back. A step doesn't run
 * again for a call that it made itself.
 */
export async function runSteps(
  steps: readonly Step[],
  call: StepCall,
  logger: Logger
): Promise<InvokeResult | undefined> {
  for (const { name, run } of steps) {
    if (call.context.inside?.includes(name)) continue
    try {
      const reason = await run(call)
      if (reason !== undefined) {
        return { kind: "extension_refused", extension: name, reason }
      }
    } catch (err) {
      // Whatever it guards must not open up to everyone when the guard breaks.
      logger.error(`Extension ${name} failed, so the operation didn't run`, {
        extension: name,
        err,
      })
      return { kind: "extension_failed", extension: name, before: true }
    }
  }
  return undefined
}
