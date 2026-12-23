import { z } from "zod"

import type { Contract } from "./contract.ts"
import type { Operation } from "./operations.ts"

/** A module as another one names it, by importing it. */
export type ModuleReference = Readonly<{ id: string; contract: Contract }>

const moduleReferenceSchema = z.custom<ModuleReference>(
  (value) =>
    (typeof value === "object" || typeof value === "function") &&
    value !== null &&
    typeof Reflect.get(value, "id") === "string" &&
    typeof Reflect.get(value, "contract") === "object",
  "Expected a module from defineModule(), as it is imported and without calling it"
)

/** The full name of every operation. A resource's are named like `items.create`. */
export type OperationName<Operations> = {
  [Name in Extract<keyof Operations, string>]: Operations[Name] extends {
    kind: "resource"
    operations: infer Generated
  }
    ? `${Name}.${Extract<keyof Generated, string>}`
    : Name
}[Extract<keyof Operations, string>]

/** The operation that has this full name. */
type OperationNamed<Operations, Name> = Name extends keyof Operations
  ? Extract<Operations[Name], Operation>
  : Name extends `${infer Resource extends Extract<keyof Operations, string>}.${infer Key}`
    ? Operations[Resource] extends { operations: infer Generated }
      ? Extract<Generated[Extract<Key, keyof Generated>], Operation>
      : never
    : never

/** Something a module adds to another one, from `before()`. */
export type Addition<Target extends Operation = Operation> = Readonly<{
  kind: "before"
  module: ModuleReference
  /** The operation's name in that module, such as `createInvite`. */
  operation: string
  /** Carries the operation's types. It has no value at runtime. */
  "~operation"?: Target
}>

const placeSchema = z.strictObject({
  module: moduleReferenceSchema,
  operation: z.string().min(1, "Expected the name of an operation"),
})

/**
 * Names the place right before another module's operation, for
 * `defineModule({ adds })`. The code that runs there goes in
 * `defineHandlers(module, handlers, { adds })`, under the same name. It can
 * refuse the operation. The app won't start if the module isn't installed or
 * has no such operation.
 * @param module The module to add to, as it is imported.
 * @param operation The operation's name. A resource's are named like `items.create`.
 */
export function before<
  const Target extends ModuleReference,
  const Name extends OperationName<Target["contract"]["operations"]>,
>(
  module: Target,
  operation: Name
): Addition<OperationNamed<Target["contract"]["operations"], Name>> {
  // Whether the operation exists is up to defineConfig(). Failing here would
  // stop an app that turned the addition off from importing the extension.
  return Object.freeze({
    kind: "before",
    ...placeSchema.parse({ module, operation }),
  })
}

export const additionsSchema = z
  .record(
    z.string().regex(/^[a-z][A-Za-z0-9]*$/, "Name additions in camelCase"),
    z.custom<Addition>(
      (value) =>
        typeof value === "object" &&
        value !== null &&
        Reflect.get(value, "kind") === "before",
      'Expected a place in another module, such as before(organizations, "createInvite")'
    )
  )
  .describe(
    'What the module adds to others, by name, such as { memberLimit: before(organizations, "createInvite") }. The code goes in defineHandlers(module, handlers, { adds }) under the same names. An app must install the modules named here.'
  )

export const neededModulesSchema = z
  .array(moduleReferenceSchema)
  .readonly()
  .describe(
    "Modules this one calls with api(), such as [billing]. An app must install them. The modules it adds to count already."
  )
