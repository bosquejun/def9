import { z } from "zod"

import { envDefinitionSchema } from "../app/env.ts"
import { additionsSchema, neededModulesSchema } from "./additions.ts"
import { contractSchema, routeSegment } from "./contract.ts"

export const publicFilesSchema = z.array(
  z.strictObject({
    path: z
      .string()
      .regex(/^\/(?:[a-zA-Z0-9_-]+\/)*[a-zA-Z0-9_-]+(?:\.[a-zA-Z0-9_-]+)*$/),
    type: z.enum([
      "text/html",
      "text/css",
      "text/javascript",
      "font/woff2",
      "image/svg+xml",
    ]),
    body: z.instanceof(Uint8Array),
  })
)

const moduleFieldsSchema = z
  .strictObject({
    id: routeSegment.describe(
      "Stable module identifier. Def9 derives default resource names from it."
    ),
    contract: contractSchema,
    server: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        "Loads the module's server code on demand, as () => import(\"./server/handlers.ts\"). Its default export is the module's defineHandlers() result. Clients import the contract entry instead, so they never load it."
      ),
    adds: additionsSchema.optional(),
    needs: neededModulesSchema.optional(),
    options: z
      .custom<z.ZodType>((value) => value instanceof z.ZodType)
      .optional()
      .describe(
        "Zod schema for the options an app passes when it installs the module, as feedback({ ... }). Services receive the parsed values."
      ),
    authProvider: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        'Loads the module\'s auth provider on demand, as () => import("./server/provider.ts"). Its default export is a defineAuthProvider() result. At most one installed module may supply an auth provider.'
      ),
    tenantProvider: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        'Loads the module\'s tenant provider on demand, as () => import("./server/tenant.ts"). Its default export is a defineTenantProvider() result. Installing it makes the app multi-tenant. At most one installed module may supply a tenant provider.'
      ),
    publicAppearance: z
      .custom<(options: unknown) => unknown>(
        (value) => typeof value === "function"
      )
      .optional()
      .describe(
        "Public identity supplied by the admin app, without private install options."
      ),
    publicFiles: z
      .custom<
        (
          options: unknown,
          appearance?: unknown
        ) => Promise<z.input<typeof publicFilesSchema>>
      >((value) => typeof value === "function")
      .optional()
      .describe(
        "Loads public, account-independent files at startup for hosts that serve module pages."
      ),
    admin: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        'Loads the module\'s admin screens, as () => import("./admin/index.ts"). Its default export is a defineAdmin() result from @def9/admin-kit. Def9 only bundles the file for the browser and never runs it on the server. Ignored unless an admin module is installed.'
      ),
    adminApp: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        'Loads the app that shows every module\'s admin screens, as () => import("./server/admin-app.ts"). Its default export is a defineAdminApp() result. At most one installed module may supply it.'
      ),
    site: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        "Loads the module's own browser app on demand, as () => import(\"./site.ts\"). Its default export is a site from a bundler package, such as viteSite() from @def9/vite. The host serves it at the site's path, which can be /."
      ),
    env: envDefinitionSchema
      .optional()
      .describe(
        "Environment variables the module reads, declared with defineEnv(). They belong to the module, never the public contract. Def9 checks them with the config."
      ),
    migrations: z
      .custom<() => Promise<unknown>>((value) => typeof value === "function")
      .optional()
      .describe(
        "Loads the module's own migrations on demand, as () => import(\"./server/migrations.ts\"). Its default export maps migration names to Kysely migrations. Def9 applies them before the app's migrations and records them in a ledger for this module."
      ),
  })
  .describe("Def9 module definition shared by the server and its callers.")

export type Module = z.infer<typeof moduleFieldsSchema>

function moduleFields(value: object) {
  if (typeof value !== "function") return value
  const fields = value as unknown as Module
  return Object.fromEntries(
    Object.keys(moduleFieldsSchema.shape).map((name) => [
      name,
      fields[name as keyof Module],
    ])
  )
}

/** Accepts the callable modules that defineModule() returns. */
export const moduleSchema = z
  .custom<Module>(
    (value) =>
      (typeof value === "object" || typeof value === "function") &&
      value !== null,
    "Expected a module from defineModule()"
  )
  .superRefine((value, context) => {
    const result = moduleFieldsSchema.safeParse(moduleFields(value))
    for (const issue of result.error?.issues ?? []) {
      context.addIssue({
        code: "custom",
        path: issue.path,
        message: issue.message,
        continue: false,
      })
    }
  })
  .describe(moduleFieldsSchema.description ?? "")

/** Parsed options a module's services receive. */
export type ModuleOptions<Definition extends Module> = Definition extends {
  options: infer Schema extends z.ZodType
}
  ? z.output<Schema>
  : undefined

type InstallArguments<Definition extends Module> = Definition extends {
  options: infer Schema extends z.ZodType
}
  ? object extends z.input<Schema>
    ? [options?: z.input<Schema>]
    : [options: z.input<Schema>]
  : []

/** A module listed in the app config with the options it was installed with. */
export type InstalledModule<Definition extends Module = Module> = Readonly<{
  module: Definition
  options: ModuleOptions<Definition>
}>

/** A module definition that installs itself when called: `modules: [feedback()]`. */
export type InstallableModule<Definition extends Module> = Definition &
  ((
    ...options: InstallArguments<Definition>
  ) => InstalledModule<InstallableModule<Definition>>)

/** Validates the options for installing a module, applying the schema's defaults. */
export function parseModuleOptions(module: Module, input?: unknown) {
  if (!module.options) {
    if (input !== undefined) {
      throw new Error(`Module ${module.id} does not take options`)
    }
    return undefined
  }
  return module.options.parse(input ?? {})
}

/**
 * Leaves the modules in `needs` out of a definition's type. TypeScript would
 * otherwise copy all of their contracts into the type declarations of a package.
 */
type WithoutNeeds<Definition extends Module> = Definition extends {
  needs: unknown
}
  ? {
      [Field in keyof Definition as Exclude<Field, "needs">]: Definition[Field]
    }
  : Definition

/** Declares a module ID, its contract, its install options, and an optional loader for its server handlers. */
export function defineModule<const Definition extends Module>(
  definition: Definition &
    Record<Exclude<keyof Definition, keyof Module>, never>
) {
  const fields = moduleFieldsSchema.parse(definition)
  const module = Object.assign(
    (input?: unknown) =>
      Object.freeze({ module, options: parseModuleOptions(module, input) }),
    Object.fromEntries(
      Object.entries(fields).filter(([, value]) => value !== undefined)
    )
  ) as unknown as InstallableModule<WithoutNeeds<Definition>>
  return Object.freeze(module)
}
