import { z, ZodType } from "zod"

import { idPrefixSchema } from "./id.js"
import {
  appSetupSchema,
  databaseProviderSchema,
  frameworkProviderSchema,
} from "./providers.js"

const routeSegment = z.string().regex(/^[A-Za-z0-9_-]+$/)
const identityName = z.string().regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/)
const operationSchema = z.instanceof(ZodType)

export const querySchema = z
  .strictObject({
    auth: z.literal("public"),
    input: operationSchema,
    output: operationSchema,
    description: z.string().optional(),
    collection: z.literal(true).optional(),
    singleton: z.literal(true).optional(),
  })
  .refine(({ collection, singleton }) => !collection || !singleton, {
    message: "A query can target a collection or a singleton",
    path: ["singleton"],
  })

export const contractSchema = z.strictObject({
  operations: z.record(routeSegment, querySchema),
})

export const moduleSchema = z.strictObject({
  id: routeSegment,
  contract: contractSchema,
  identity: z
    .strictObject({
      singular: identityName.optional(),
      plural: identityName.optional(),
      idPrefix: idPrefixSchema.optional(),
    })
    .optional(),
})

export const serverModuleSchema = z.strictObject({
  module: moduleSchema,
  database: databaseProviderSchema.optional(),
  setup: appSetupSchema,
})

export type ServerModule = z.infer<typeof serverModuleSchema>

export function unwrapModule(entry: Module | ServerModule) {
  return "module" in entry ? entry.module : entry
}

export const appConfigSchema = z.strictObject({
  framework: frameworkProviderSchema.optional(),
  database: databaseProviderSchema.optional(),
  setup: appSetupSchema.optional(),
  modules: z
    .array(z.union([moduleSchema, serverModuleSchema]))
    .readonly()
    .superRefine((modules, context) => {
      const ids = new Set<string>()
      for (const [index, entry] of modules.entries()) {
        const module = unwrapModule(entry)
        if (ids.has(module.id)) {
          context.addIssue({
            code: "custom",
            path: "module" in entry ? [index, "module", "id"] : [index, "id"],
            message: `Duplicate module ID: ${module.id}`,
          })
        }
        ids.add(module.id)
      }
    }),
})

export type Query = z.infer<typeof querySchema>
export type Contract = z.infer<typeof contractSchema>
export type Module = z.infer<typeof moduleSchema>
export type AppConfig = z.infer<typeof appConfigSchema>
