import {
  isModuleAdmin,
  ModulesContext,
  type ModuleAdmin,
} from "@def9/admin-kit/host"
import { createClient } from "@def9/client"
import { createQueryOptions } from "@def9/client/query"
import { Toaster } from "@def9/ui/components/sonner"
import { QueryClientProvider } from "@tanstack/react-query"
import { RouterProvider } from "@tanstack/react-router"

import { contract } from "../contract.ts"
import { createAccess } from "./access/access.ts"
import { createAdminRouter } from "./router.tsx"
import { ShellContext } from "./shell/context.ts"

/** Builds the whole admin from the installed modules' screens. */
export function createAdmin({
  path,
  title,
  modules,
}: {
  path: string
  title: string
  modules: Record<string, ModuleAdmin>
}) {
  for (const [id, module] of Object.entries(modules)) {
    if (isModuleAdmin(module)) continue
    throw new Error(
      `The admin entry of module ${id} must default-export a defineAdmin() result from @def9/admin-kit`
    )
  }
  const contracts = Object.fromEntries(
    Object.entries(modules).map(([id, module]) => [id, module.contract])
  )
  const api = createClient({ modules: contracts })
  const q = createQueryOptions(api)
  const installed = new Map(
    Object.entries(modules).map(([id, module]) => [
      module.contract,
      { id, api: api[id], q: q[id] },
    ])
  )
  const access = createAccess(
    createQueryOptions(createClient({ modules: { admin: contract } })).admin
      .getAccess
  )
  const account = Object.entries(modules).find(([, { account }]) => account)
  const router = createAdminRouter({ path, modules })

  return (
    <ModulesContext value={installed}>
      <ShellContext
        value={{
          title,
          modules,
          access,
          account: account && { id: account[0], ...account[1].account! },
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
