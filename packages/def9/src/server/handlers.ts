import { z } from "zod"

import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import type { ErrorDetails } from "../contract/errors.ts"
import type { Page } from "../data/pagination.ts"
import type { AppSetup, DatabaseProvider } from "../app/providers.ts"
import { serverModuleSchema, type ServerModule } from "../app/config.ts"
import { moduleSchema, type Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
import { isResource } from "../contract/resource.ts"
import type { Actor, UseApi } from "./api.ts"
import { parseResourceHandler, type ResourceHandler } from "./resources.ts"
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
  /** Calls another installed module's operations as this operation's actor. */
  api: UseApi
  /** Who the operation runs as, or null for an anonymous caller. */
  actor: "public" extends DefinitionOperation["auth"] ? Actor | null : Actor
  error<Code extends DeclaredErrorCode<DefinitionOperation>>(
    code: Code,
    ...details: ErrorDetails<Definition["contract"]["errors"], Code>
  ): Error
  /** The IP address the request came from, when the host passes it. */
  ip: string | undefined
  authUser: "public" extends DefinitionOperation["auth"]
    ? AuthUser | null
    : AuthUser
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

/** Implements declared operations with handler input and return types inferred from their Zod schemas. */
export function defineHandlers<const Definition extends Module>(
  module: Definition,
  handlers: Handlers<NoInfer<Definition>>
) {
  moduleSchema.parse(module)
  // This checks operation names, callability, and resource models. Each
  // operation's schemas establish its specific handler signature.
  parseHandlers(module, handlers)
  return { module, handlers: { ...handlers } as Handlers<Definition> }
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
