import type {
  Contract,
  ContractErrors,
  InputArguments,
  Operation,
  OperationErrors,
  OperationMeta,
  OperationReference,
} from "@def9/core"
import type { z } from "zod"

/** A value after a trip through JSON. A `Date` arrives as its ISO string. */
export type Json<Value> = unknown extends Value
  ? Value
  : Value extends string | number | boolean | null | undefined
    ? Value
    : Value extends { toJSON(...input: never[]): infer Text }
      ? Json<Text>
      : Value extends bigint | symbol | ((...input: never[]) => unknown)
        ? never
        : Value extends object
          ? { [Key in keyof Value]: Json<Value[Key]> }
          : never

/** Settings for one call. */
export type CallOptions = {
  /** Cancels the request. The call then rejects with the signal's reason. */
  signal?: AbortSignal
  /** Headers for this call, over the client's own. */
  headers?: HeadersInit
}

/** Settings for one call of an operation that is safe to send again. */
export type IdempotentCallOptions = CallOptions & {
  /**
   * Names this request. The client makes a key for each call and sends the
   * request again with it after a lost connection. Pass your own to also cover
   * a person who tries again: the same key gets the first answer.
   */
  idempotencyKey?: string
}

type OptionsOf<Definition extends Operation> = Definition extends {
  idempotent: true
}
  ? IdempotentCallOptions
  : CallOptions

type CallArguments<Definition extends Operation> =
  InputArguments<Definition> extends [input: infer Input]
    ? [input: Input, options?: OptionsOf<Definition>]
    : [input?: InputArguments<Definition>[0], options?: OptionsOf<Definition>]

/** What a call resolves with. */
export type CallResult<Definition extends Operation> = {
  readonly data: Json<z.output<Definition["output"]>>
  readonly meta: OperationMeta<Definition>
}

/** One operation, called over HTTP. */
export interface ClientOperation<
  Definition extends Operation = Operation,
  Errors = unknown,
> extends OperationReference<Errors> {
  (...input: CallArguments<Definition>): Promise<CallResult<Definition>>
  /** The operation's contract, such as its `input` schema for validating a form. */
  readonly definition: Definition
}

type ClientEntry<Entry, Errors> = Entry extends {
  kind: "resource"
  operations: infer Calls
}
  ? {
      readonly [Name in keyof Calls]: Calls[Name] extends Operation
        ? ClientOperation<
            Calls[Name],
            Json<OperationErrors<Calls[Name], Errors>>
          >
        : never
    }
  : Entry extends Operation
    ? ClientOperation<Entry, Json<OperationErrors<Entry, Errors>>>
    : never

export type ModuleContracts = Readonly<Record<string, Contract>>

/** Every module's operations, by module ID. Webhooks and file transfers use their own wire formats. */
export type Client<Modules extends ModuleContracts> = {
  readonly [Id in keyof Modules]: {
    readonly [
      Name in keyof Modules[Id]["operations"] as Modules[Id]["operations"][Name] extends
        | {
            webhook: object
          }
        | { input: { def9Transfer: unknown } }
        ? never
        : Name
    ]: ClientEntry<Modules[Id]["operations"][Name], ContractErrors<Modules[Id]>>
  }
}
