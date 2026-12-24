import { z } from "zod"

import type { DeclaredRateLimit } from "../rate-limit/rules.ts"
import { mutation, mutationSchema, successOutput } from "./operations.ts"
import { webhookSchema } from "./webhook-schema.ts"

const { path, rateLimit, errors, label, description } = mutationSchema.shape
const webhookOptionsSchema = z.strictObject({
  path,
  headers: webhookSchema.shape.headers,
  rateLimit: rateLimit.default(false),
  errors,
  label,
  description,
})

interface WebhookOptions {
  /** Endpoint path under the module base URL, such as "/webhooks/payments". */
  path?: string
  /** Request headers the handler needs, in lowercase, such as the sender's signature. */
  headers: readonly [string, ...string[]]
  /** Off unless you set one, because a sender that is refused has to try again later. */
  rateLimit?: DeclaredRateLimit
  errors?: readonly string[]
  label?: string
  description?: string
}

type WebhookInput<Name extends string> = z.ZodObject<{
  body: z.ZodString
  headers: z.ZodObject<Record<Name, z.ZodOptional<z.ZodString>>>
}>

/**
 * Declares a request that another service sends, such as a payment provider.
 * Anyone can call it, so the handler has to check who sent it. For that it gets
 * the exact text of the body, because a signature fits nothing else, and the
 * headers named here. It returns `{ success: true }`.
 * @param definition Path, the headers the handler needs, and the errors it can raise.
 */
export function webhook<const Definition extends WebhookOptions>(
  definition: Definition & WebhookOptions
) {
  const { headers, ...options } = webhookOptionsSchema.parse(definition)
  const names = headers as readonly Definition["headers"][number][]
  return mutation({
    ...options,
    auth: "public",
    input: z.object({
      body: z.string().describe("The exact text of the request's body."),
      headers: z.object(
        Object.fromEntries(names.map((name) => [name, z.string().optional()]))
      ),
    }),
    output: successOutput,
    webhook: { headers },
  }) as unknown as Omit<Definition, "headers"> & {
    readonly auth: "public"
    readonly method: "POST"
    readonly input: WebhookInput<Definition["headers"][number]>
    readonly output: typeof successOutput
    readonly webhook: { readonly headers: Definition["headers"] }
  }
}
