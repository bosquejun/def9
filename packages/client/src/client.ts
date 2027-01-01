import type { Contract, Operation } from "@def9/core"
import { listOperations } from "@def9/core/adapters"
import { createRouteTable } from "@def9/http/routes"
import { z } from "zod"

import { send, type Target, type Transport } from "./request.ts"
import type { Client, IdempotentCallOptions, ModuleContracts } from "./types.ts"

const baseUrlSchema = z
  .string()
  .refine((value) => {
    if (value === "") return true
    if (/[?#]/.test(value)) return false
    if (value.startsWith("/")) return !value.startsWith("//")
    return /^https?:\/\//i.test(value) && URL.canParse(value)
  }, 'Expected an http(s) URL, or a path such as "/backend", without a query or hash')
  .transform((value) => value.replace(/\/+$/, ""))

const clientOptionsSchema = z.strictObject({
  modules: z
    .record(
      z.string(),
      z.custom<Contract>(
        (value) =>
          typeof value === "object" && value !== null && "operations" in value,
        "Expected a contract from defineContract() or combineContracts()"
      )
    )
    .describe(
      "The contracts to call, keyed by the ID each module is installed with. Import them from the module's contract entry."
    ),
  baseUrl: baseUrlSchema
    .default("")
    .describe(
      "Where the app is served, before /api. Defaults to the page's own origin, so only pages on another origin and code outside a browser need it."
    ),
  headers: z
    .custom<NonNullable<Transport["headers"]>>(
      (value) =>
        typeof value === "function" ||
        (typeof value === "object" && value !== null)
    )
    .optional()
    .describe(
      "Headers for every call, or a function that returns them for each call, such as an authorization header with an API key."
    ),
  tenant: z
    .custom<string | (() => string | undefined)>(
      (value) => typeof value === "string" || typeof value === "function"
    )
    .optional()
    .describe(
      "The tenant, such as an organization, every call acts in, sent as the Def9-Tenant header. Pass a function to read the current one on each call, such as after switching organizations."
    ),
  fetch: z
    .custom<typeof globalThis.fetch>((value) => typeof value === "function")
    .optional()
    .describe("Replaces the global fetch, such as in a test."),
})

/** Settings for `createClient()`. */
export type ClientOptions<Modules extends ModuleContracts = ModuleContracts> =
  Omit<z.input<typeof clientOptionsSchema>, "modules"> & { modules: Modules }

/**
 * Creates a typed client for the operations of an app's modules. Each call
 * resolves with `{ data, meta }` and throws a `Def9Error` when it fails.
 * @param options The contracts to call, and where and how to reach the app.
 */
export function createClient<const Modules extends ModuleContracts>(
  options: ClientOptions<Modules>
): Client<Modules> {
  const { modules, tenant, ...settings } = clientOptionsSchema.parse(options)
  const currentTenant = () => (typeof tenant === "function" ? tenant() : tenant)
  function transport(id: string | undefined) {
    return tenant === undefined
      ? settings
      : {
          ...settings,
          headers: withTenant(settings.headers, id),
        }
  }

  function createModule(id: string, contract: Contract) {
    const { byOperation } = createRouteTable(listOperations(id, contract))

    function createCall(name: string, definition: Operation) {
      const route = byOperation.get(name)
      if (!route) throw new Error(`Missing route for ${id}.${name}`)
      const operation = `${id}.${name}`
      const target: Target = {
        operation,
        route,
        paginated: "paginate" in definition && definition.paginate === true,
        idempotent:
          "idempotent" in definition && definition.idempotent === true,
      }
      return Object.freeze(
        Object.assign(
          (input?: unknown, options?: IdempotentCallOptions) =>
            send(transport(currentTenant()), target, input, options),
          {
            operation,
            definition,
            // A retry or a later page must use the same tenant as its key.
            snapshot() {
              const id = currentTenant()
              const bound = transport(id)
              return {
                tenant: id,
                call: (input: unknown, options?: IdempotentCallOptions) =>
                  send(bound, target, input, options),
              }
            },
          }
        )
      )
    }

    return Object.freeze(
      Object.fromEntries(
        Object.entries(contract.operations)
          .filter(
            ([, entry]) =>
              !("webhook" in entry && entry.webhook) &&
              !("input" in entry && "def9Transfer" in entry.input)
          )
          .map(([name, entry]) => [
            name,
            "kind" in entry
              ? Object.freeze(
                  Object.fromEntries(
                    Object.entries(entry.operations).map(
                      ([operation, definition]) => [
                        operation,
                        createCall(`${name}.${operation}`, definition),
                      ]
                    )
                  )
                )
              : createCall(name, entry),
          ])
      )
    )
  }

  // Each contract's schemas establish the specific call signatures.
  return Object.freeze(
    Object.fromEntries(
      Object.entries(modules).map(([id, contract]) => [
        id,
        createModule(id, contract),
      ])
    )
  ) as Client<Modules>
}

/** Adds the Def9-Tenant header to the headers every call sends. */
function withTenant(
  shared: Transport["headers"],
  id: string | undefined
): Transport["headers"] {
  return async () => {
    const headers = new Headers(
      typeof shared === "function" ? await shared() : shared
    )
    if (id) headers.set("def9-tenant", id)
    else headers.delete("def9-tenant")
    return headers
  }
}
