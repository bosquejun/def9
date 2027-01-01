import { mutation, query, type Mutation, type Query } from "@def9/core"
import { z } from "zod"

const byteLimit = z
  .int()
  .positive()
  .default(1024 * 1024)
// The schema survives contract composition. Keep the HTTP trait here so the
// core only needs to validate ordinary operation input and output.
const requestInput = (def9Transfer: number | "download") =>
  Object.assign(
    z.object({
      request: z.instanceof(Request),
      id: z.string().optional(),
    }),
    { def9Transfer }
  )

type Input = ReturnType<typeof requestInput>
type Transfer<D> = D & { input: Input } & (D extends { auth: unknown }
    ? {}
    : { auth: "authenticated" })
export const responseOutput = () =>
  z.strictObject({ response: z.instanceof(Response) })

type Options = Partial<
  Pick<
    Query,
    | "auth"
    | "path"
    | "tenant"
    | "rateLimit"
    | "errors"
    | "label"
    | "description"
  >
>

// query() and mutation() validate the common operation fields.
const uploadOptions = z.looseObject({
  method: z.enum(["POST", "PUT"]).optional(),
  input: z.never().optional(),
  webhook: z.never().optional(),
  idempotent: z.never().optional(),
})
const downloadOptions = z.looseObject({
  input: z.never().optional(),
  output: z.never().optional(),
  paginate: z.never().optional(),
})

/** Receive a bounded Fetch request and return the declared JSON result. */
export function upload<
  const D extends Options & {
    method?: "POST" | "PUT"
    maxBytes?: number
    output: Mutation["output"]
  },
>(definition: D) {
  uploadOptions.parse(definition)
  const { maxBytes, ...options } = definition
  const limit = byteLimit.parse(maxBytes)
  return mutation({
    ...options,
    input: requestInput(limit),
  }) as unknown as Transfer<
    Omit<D, "maxBytes" | "method"> & {
      method: D extends { method: "PUT" } ? "PUT" : "POST"
    }
  >
}

/** Return a Fetch response, including its status, headers and byte stream. */
export function download<const D extends Options>(definition: D) {
  downloadOptions.parse(definition)
  return query({
    ...definition,
    input: requestInput("download"),
    output: responseOutput(),
  }) as Transfer<D & { output: ReturnType<typeof responseOutput> }>
}

/** Read the transport trait without relying on a shared module instance. */
export function transferOf(input: z.ZodType) {
  const value = "def9Transfer" in input && input.def9Transfer
  if (value === "download") return value
  if (typeof value === "number") return byteLimit.parse(value)
}
