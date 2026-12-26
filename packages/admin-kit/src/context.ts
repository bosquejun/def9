import type { Client } from "@def9/client"
import type { ClientQueryOptions } from "@def9/client/query"
import type { Contract, Permission } from "@def9/core"
import { createContext, useContext } from "react"

import type { TenantBrand } from "./tenant-brand.ts"

type InstalledModule = { id: string; api: unknown; q: unknown }

/** Every installed module with admin screens, by its contract. */
export const ModulesContext = createContext<
  ReadonlyMap<Contract, InstalledModule> | undefined
>(undefined)

export type Grants = { global: readonly string[]; current: readonly string[] }
export const GrantsContext = createContext<Grants>({ global: [], current: [] })

export function usePermission(
  contract: Contract,
  permission: Permission,
  scope: keyof Grants = "global"
) {
  const { id } = useModule(contract)
  return useContext(GrantsContext)[scope].includes(id + ":" + permission.name)
}

/** The tenant the admin works in, such as an organization. */
export type TenantState = {
  /**
   * The open tenant as the address names it, by its ID or another name such as
   * a slug, or null when none is open.
   */
  id: string | null
  /**
   * Whose name and logo the page carries in place of the app's: the open
   * tenant's, or while none is open, that of the one an invite link is for.
   * Null on the app's own pages.
   */
  brand: TenantBrand | null
  /** Whether the person may use the admin app-wide, such as staff. */
  staff: boolean
  /** The tenant opened last on this device, to offer it first. */
  last: string | null
  /** The address of the admin outside any tenant, to build links to share. */
  home: string
  /** Opens another tenant, or none, which reloads the admin under its address. */
  open(id: string | null): void
}

export const TenantContext = createContext<TenantState>({
  id: null,
  brand: null,
  staff: true,
  last: null,
  home: "/",
  open() {
    throw new Error("This admin has no tenants")
  },
})

/**
 * The tenant the admin works in, such as an organization. Every call a page
 * makes is sent in it, as the Def9-Tenant header.
 */
export function useTenant() {
  return useContext(TenantContext)
}

/** The ID of the module whose page or widget is being rendered. */
export const ModuleIdContext = createContext<string | undefined>(undefined)

/** Which of a module's pages are being rendered: its own, or its settings. */
export type ModuleArea = "pages" | "settings"
export const ModuleAreaContext = createContext<ModuleArea>("pages")

/**
 * The element that floating page controls, such as `UnsavedChanges`, render
 * into: the bottom of the workspace, which stays put while the page scrolls.
 */
export const FloatingAreaContext = createContext<HTMLElement | null>(null)

/**
 * Where an `AdminPage` reports its title, so the admin can name the page in
 * its breadcrumbs and the browser tab.
 */
export const PageTitleContext = createContext<
  ((title: string | undefined) => void) | undefined
>(undefined)

export function useModuleId() {
  const id = useContext(ModuleIdContext)
  if (id === undefined) {
    throw new Error("Use this inside a page or widget of defineAdmin()")
  }
  return id
}

type ModuleClient<Definition extends Contract> = Client<{
  module: Definition
}>["module"]

/**
 * Returns the client of an installed module: `api` calls its operations, and
 * `q` has their TanStack Query options.
 */
export function useModule<const Definition extends Contract>(
  contract: Definition
) {
  const installed = useContext(ModulesContext)?.get(contract)
  if (!installed) {
    throw new Error(
      "This contract belongs to no module with admin screens. Pass the same contract as to defineAdmin()."
    )
  }
  return installed as {
    /** The module's ID, which its pages are under. */
    id: string
    api: ModuleClient<Definition>
    q: ClientQueryOptions<ModuleClient<Definition>>
  }
}
