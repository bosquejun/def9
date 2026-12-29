import { z } from "zod"

import { authProviderSchema, type AuthProvider } from "../app/auth.ts"
import type { Logger } from "../app/logger.ts"
import {
  moduleSchema,
  type Module,
  type ModuleOptions,
} from "../contract/module.ts"
import type { InstalledPermission } from "../contract/permissions.ts"
import type { AdminLinks } from "./admin/links.ts"
import type { UseService } from "./services.ts"

type AuthProviderFactory<Definition extends Module> = (context: {
  /** Where the app's admin is. Undefined in an app without one. */
  admin?: AdminLinks
  /** Set while someone develops the app: a secret that stays the same when it restarts. */
  developToken?: string
  /** Structured logger scoped to the module that provides auth. */
  logger: Logger
  /** The options the app installed the module with. */
  options: ModuleOptions<Definition>
  /** Every permission the installed modules declare, by full name. */
  permissions: readonly InstalledPermission[]
  /** Whether an installed module provides tenants, such as organizations. */
  hasTenants: boolean
  /** Resolves the module's own module-lifetime services. */
  use: UseService<Definition, "module">
}) => AuthProvider | Promise<AuthProvider>

export type AuthProviderDefinition<Definition extends Module = Module> =
  Readonly<{ module: Definition; create: AuthProviderFactory<Definition> }>

/**
 * Builds a module's auth provider at app startup from its install options and
 * services. Default-export it from the file the module's `authProvider`
 * loader imports.
 */
export function defineAuthProvider<const Definition extends Module>(
  module: Definition,
  create: AuthProviderFactory<NoInfer<Definition>>
): AuthProviderDefinition<Definition> {
  moduleSchema.parse(module)
  z.custom((value) => typeof value === "function", "Expected a function").parse(
    create
  )
  return Object.freeze({ module, create })
}

/** Loads and builds the auth provider a module supplies. */
export async function loadAuthProvider(
  module: Module,
  options: unknown,
  use: UseService<Module, "module">,
  logger: Logger,
  permissions: readonly InstalledPermission[],
  hasTenants: boolean,
  admin?: AdminLinks,
  developToken = admin?.develop?.token
) {
  try {
    const loaded = z
      .object({
        default: z.object({
          module: z.custom<Module>(
            (value) => value === module,
            `Expected an auth provider for module ${module.id}`
          ),
          create: z.custom<AuthProviderFactory<Module>>(
            (value) => typeof value === "function"
          ),
        }),
      })
      .parse(await module.authProvider?.())
    return authProviderSchema.parse(
      await loaded.default.create({
        admin,
        developToken,
        logger,
        options: options as ModuleOptions<Module>,
        permissions,
        hasTenants,
        use,
      })
    )
  } catch (error) {
    throw new Error(`Failed to load the auth provider of ${module.id}`, {
      cause: error,
    })
  }
}

/** Forwards to a provider that startup fills in once module services exist. */
export function deferredAuthProvider(get: () => AuthProvider | undefined) {
  function provider() {
    const current = get()
    if (!current) throw new Error("Start the app before invoking operations")
    return current
  }
  return {
    resolve: (credentials) => provider().resolve(credentials),
    hasPermission: (user, name, scope) =>
      provider().hasPermission(user, name, scope),
    // Reads the method when called, because the provider loads at startup.
    get canGrantRoles() {
      const current = provider()
      return current.canGrantRoles?.bind(current)
    },
    visitorsMay: async (name) =>
      (await provider().visitorsMay?.(name)) ?? false,
    accountExists: async (userId) =>
      (await provider().accountExists?.(userId)) ?? true,
  } satisfies AuthProvider
}
