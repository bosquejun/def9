import { z } from "zod"

import type { Logger } from "../app/logger.ts"
import {
  resolvedTenantSchema,
  tenantProviderSchema,
  type ResolvedTenant,
  type TenantProvider,
} from "../app/tenant.ts"
import type { AuthProvider, AuthUser } from "../app/auth.ts"
import {
  moduleSchema,
  type Module,
  type ModuleOptions,
} from "../contract/module.ts"
import type { UseService } from "./services.ts"

type TenantProviderFactory<Definition extends Module> = (context: {
  /** Structured logger scoped to the module that provides tenants. */
  logger: Logger
  /** The options the app installed the module with. */
  options: ModuleOptions<Definition>
  /** Resolves the module's own module-lifetime services. */
  use: UseService<Definition, "module">
}) => TenantProvider | Promise<TenantProvider>

export type TenantProviderDefinition<Definition extends Module = Module> =
  Readonly<{ module: Definition; create: TenantProviderFactory<Definition> }>

/**
 * Builds a module's tenant provider at app startup, from its install options
 * and services. Default-export it from the file the module's `tenantProvider`
 * loader imports.
 */
export function defineTenantProvider<const Definition extends Module>(
  module: Definition,
  create: TenantProviderFactory<NoInfer<Definition>>
): TenantProviderDefinition<Definition> {
  moduleSchema.parse(module)
  z.custom((value) => typeof value === "function", "Expected a function").parse(
    create
  )
  return Object.freeze({ module, create })
}

/** Loads and builds the tenant provider a module supplies. */
export async function loadTenantProvider(
  module: Module,
  options: unknown,
  use: UseService<Module, "module">,
  logger: Logger
) {
  try {
    const loaded = z
      .object({
        default: z.object({
          module: z.custom<Module>(
            (value) => value === module,
            `Expected a tenant provider for module ${module.id}`
          ),
          create: z.custom<TenantProviderFactory<Module>>(
            (value) => typeof value === "function"
          ),
        }),
      })
      .parse(await module.tenantProvider?.())
    return tenantProviderSchema.parse(
      await loaded.default.create({
        logger,
        options: options as ModuleOptions<Module>,
        use,
      })
    )
  } catch (error) {
    throw new Error(`Failed to load the tenant provider of ${module.id}`, {
      cause: error,
    })
  }
}

/** Forwards to a provider that startup fills in once module services exist. */
export function deferredTenantProvider(
  get: () => TenantProvider | undefined
): TenantProvider {
  return {
    get sharedRoles() {
      return get()?.sharedRoles
    },
    resolve(request) {
      const current = get()
      if (!current) throw new Error("Start the app before invoking operations")
      return current.resolve(request)
    },
    async isInviteOpen(request) {
      return (await get()?.isInviteOpen?.(request)) === true
    },
    async leaveTenants(userId) {
      return (await get()?.leaveTenants?.(userId)) ?? null
    },
  }
}

/** Asks the provider whether the caller may act in the tenant they named. */
export async function resolveTenant(
  provider: TenantProvider,
  user: AuthUser | null,
  tenant: string,
  auth: AuthProvider | undefined
): Promise<ResolvedTenant | null> {
  const can = async (permission: `${string}:${string}`) =>
    Boolean(user && auth && (await auth.hasPermission(user, permission)))
  const resolved = await provider.resolve({ user, tenant, can })
  if (!resolved) return null
  // The ID may differ from what the caller named, such as for a slug.
  const found = resolvedTenantSchema.parse(resolved)
  // A caller of one tenant stays in it, whatever the provider says.
  const own = user?.tenantAccess?.id
  return own === undefined || own === found.id ? found : null
}
