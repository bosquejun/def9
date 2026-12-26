import type { ModuleAdmin } from "@def9/admin-kit/host"
import { createContext, useContext } from "react"

import type { AdminOptions } from "../../index.ts"
import type { Access } from "../access/access.ts"
import type { AdminQueries } from "../admin.tsx"
import type { BrandQuery } from "../brand/query.ts"
import type { ScreenOwner } from "../usage/count-screens.ts"

type Shell = {
  branding?: AdminOptions["branding"]
  shellModule?: string
  title: string
  modules: Record<string, ModuleAdmin>
  access: Access
  /** The admin module's own operations, for the whole app. */
  q: AdminQueries
  /** Adds to the anonymous count of opened screens. */
  countScreen(owner: ScreenOwner): void
  /** The sign-in screen and account menu, with the module they came from. */
  account: ({ id: string } & NonNullable<ModuleAdmin["account"]>) | undefined
  /** The tenant switcher and start screen, with the module they came from. */
  tenants: ({ id: string } & NonNullable<ModuleAdmin["tenants"]>) | undefined
  /** The tenant the address names, or null. */
  tenant: string | null
  /** Finds whose name and logo the page carries. */
  brand: BrandQuery
  /** The admin's address outside any tenant. */
  home: string
  /** Opens another tenant, or none, by loading its address. */
  open(id: string | null): void
}

export const ShellContext = createContext<Shell | undefined>(undefined)

export function useShell() {
  const shell = useContext(ShellContext)
  if (!shell) throw new Error("Render this inside the admin")
  return shell
}
