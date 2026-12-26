import {
  isModuleAdmin,
  ModulesContext,
  TenantContext,
  type ModuleAdmin,
} from "@def9/admin-kit/host"
import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { Toaster } from "@def9/ui/components/sonner"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"

import { contract } from "../contract.ts"
import { createAccess } from "./access/access.ts"
import { createBrandQuery } from "./brand/query.ts"
import { createAdminRouter } from "./router.tsx"
import { ShellContext } from "./shell/context.ts"
import type { AdminOptions } from "../index.ts"
import { rememberTenant, tenantAddress } from "./tenants.ts"
import type { ScreenOwner } from "./usage/count-screens.ts"

/** Query options for the admin module's own operations. */
const adminQueries = (tenant?: string) =>
  createQueryOptions(createClient({ modules: { admin: contract }, tenant }))
    .admin
export type AdminQueries = ReturnType<typeof adminQueries>

/** Builds the whole admin from the installed modules' screens. */
export function createAdmin({
  path,
  branding,
  shellModule,
  title,
  modules,
}: {
  path: string
  branding?: AdminOptions["branding"]
  shellModule?: string
  title: string
  modules: Record<string, ModuleAdmin>
}) {
  for (const [id, module] of Object.entries(modules)) {
    if (isModuleAdmin(module)) continue
    throw new Error(
      `The admin entry of module ${id} must default-export a defineAdmin() result from @def9/admin-kit`
    )
  }
  if (shellModule && !modules[shellModule]?.shell)
    throw new Error(
      `admin({ shellModule: "${shellModule}" }) needs an installed module of that ID whose defineAdmin() has a shell`
    )
  const contracts = Object.fromEntries(
    Object.entries(modules).map(([id, module]) => [id, module.contract])
  )
  // The open tenant, such as an organization, is part of the address, so a
  // shared link opens in it. Every call is sent in it.
  const tenants = Object.entries(modules).find(([, admin]) => admin.tenants)
  const { tenant, base } = tenantAddress(path, Boolean(tenants))
  const api = createClient({ modules: contracts, tenant: tenant ?? undefined })
  const q = createQueryOptions(api)
  const installed = new Map(
    Object.entries(modules).map(([id, module]) => [
      module.contract,
      { id, api: api[id], q: q[id] },
    ])
  )
  const accessQuery = (tenant?: string) => adminQueries(tenant).getAccess
  const { admin } = createClient({
    modules: { admin: contract },
    tenant: tenant ?? undefined,
  })
  // A count that gets lost isn't worth telling anyone about.
  const countScreen = (screen: ScreenOwner) =>
    void admin.countScreen({ screen }).catch(() => {})
  const access = createAccess({
    app: accessQuery(),
    tenant: tenant === null ? undefined : accessQuery(tenant),
    tenants: Boolean(tenants),
  })
  const account = Object.entries(modules).find(([, { account }]) => account)
  const provider = tenants && { id: tenants[0], ...tenants[1].tenants! }
  const brand = createBrandQuery({
    tenants: provider,
    tenant,
    api: provider && api[provider.id],
    queryClient: access.queryClient,
  })
  const router = createAdminRouter({ path: base, modules })
  const open = (id: string | null) => {
    const target =
      id === null ? `${path}/` : `${path}/o/${encodeURIComponent(id)}/`
    if (id !== null) rememberTenant(id)
    window.location.assign(target)
  }

  return (
    <ModulesContext value={installed}>
      <ShellContext
        value={{
          title,
          branding,
          shellModule,
          modules,
          access,
          q: adminQueries(),
          countScreen,
          account: account && { id: account[0], ...account[1].account! },
          tenants: provider,
          tenant,
          brand,
          open,
          home: `${window.location.origin}${path}`,
        }}
      >
        <QueryClientProvider client={access.queryClient}>
          <RouterProvider router={router} />
          <Toaster />
        </QueryClientProvider>
      </ShellContext>
    </ModulesContext>
  )
}
