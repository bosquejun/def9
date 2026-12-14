import { z } from "zod"

import type { AuthProvider, AuthUser } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import type { ErrorDetails } from "../contract/errors.ts"
import type { Page } from "../data/pagination.ts"
import type { AppSetup, DatabaseProvider } from "../app/providers.ts"
import { serverModuleSchema, type ServerModule } from "../app/config.ts"
import { moduleSchema, type Module } from "../contract/module.ts"
import type { Operation } from "../contract/operations.ts"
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
  error<Code extends DeclaredErrorCode<DefinitionOperation>>(
    code: Code,
    ...details: ErrorDetails<Definition["contract"]["errors"], Code>
  ): Error
  user: "public" extends DefinitionOperation["auth"]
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
  [Name in keyof Definition["contract"]["operations"]]?: Handler<
    Definition["contract"]["operations"][Name],
    Definition
  >
}

const handlerSchema = z
  .custom<Handler<Operation>>(
    (value) => typeof value === "function",
    "Expected a handler function"
  )
  .describe("Server function that implements one declared operation.")

export function handlersSchema(operations: Module["contract"]["operations"]) {
  const operationName = z
    .string()
    .refine(
      (name) => Object.hasOwn(operations, name),
      "Expected a declared operation name"
    )
  return z
    .record(operationName, handlerSchema)
    .describe(
      "Server handlers keyed by the operation names in the module contract."
    )
}

/** Implements declared operations with handler input and return types inferred from their Zod schemas. */
export function defineHandlers<const Definition extends Module>(
  module: Definition,
  handlers: Handlers<NoInfer<Definition>>
) {
  const { contract } = moduleSchema.parse(module)
  const parsed = handlersSchema(contract.operations).parse(handlers)

  // The record schema checks operation names and callability. Each operation's
  // input and output schemas establish its specific handler signature.
  return { module, handlers: parsed as unknown as Handlers<Definition> }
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
): ServerModule & { module: Definition } {
  const registration = { ...options, module }
  serverModuleSchema.parse(registration)
  return registration
}

export type HandlerGroup<Definition extends Module> = ReturnType<
  typeof defineHandlers<Definition>
>
