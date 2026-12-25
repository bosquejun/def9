import { z } from "zod"

import { moduleSchema, type Module } from "../contract/module.ts"
import { windowSchema, type RateLimit } from "../rate-limit/rules.ts"

const cacheOptionsSchema = z
  .strictObject({
    name: z
      .string()
      .regex(
        /^[a-zA-Z][a-zA-Z0-9-]{0,63}$/,
        "Use letters, digits and hyphens, starting with a letter"
      )
      .describe("Names the cache within its module. Part of every stored key."),
    value: z
      .instanceof(z.ZodType)
      .describe(
        "Zod schema for one cached value. Values must survive JSON. A stored value that no longer matches is loaded again."
      ),
    ttl: windowSchema.describe(
      'How long a value may be reused, such as "30s", "15m", "1h" or "1d".'
    ),
    tenant: z
      .boolean()
      .optional()
      .describe(
        "Whether each tenant has its own values. A cache used in an operation that runs in a tenant must say."
      ),
  })
  .describe("Values a module keeps for a while instead of loading them again.")

/** A module's cache, from `defineCache()`. */
export type CacheDefinition<
  Definition extends Module = Module,
  Value extends z.ZodType = z.ZodType,
> = Readonly<
  Omit<z.output<typeof cacheOptionsSchema>, "value"> & {
    module: Definition
    value: Value
  }
>

/**
 * Defines values a module keeps for a while. Read them from a service with
 * `cache.remember(definition, key, load)`, and drop one that changed with
 * `cache.delete(definition, key)`.
 */
export function defineCache<
  const Definition extends Module,
  Value extends z.ZodType,
>(
  module: Definition,
  options: {
    name: string
    value: Value
    ttl: RateLimit["window"]
    tenant?: boolean
  }
): CacheDefinition<Definition, Value> {
  moduleSchema.parse(module)
  const parsed = cacheOptionsSchema.parse(options)
  return Object.freeze({ ...parsed, module }) as CacheDefinition<
    Definition,
    Value
  >
}
