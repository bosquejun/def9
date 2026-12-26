import type { QueryClient } from "@tanstack/react-query"
import { z } from "zod"

/** What people know a tenant by, such as an organization's name and logo. */
export const tenantBrandSchema = z.object({
  name: z.string().min(1),
  logo: z
    .string()
    .nullable()
    .describe("A square image as a data: URL, or null to show its initials."),
})
export type TenantBrand = z.output<typeof tenantBrandSchema>

/** What `tenants.brand` of defineAdmin() receives. */
export type TenantBrandContext = {
  /** The module's ID, as useModule().id. */
  id: string
  /** The module's client, as useModule().api. Nobody may be signed in yet. */
  api: any
  /** The admin's cache, to share an answer with the module's screens. */
  queryClient: QueryClient
  /** The tenant the address names, or null when it names none. */
  tenant: string | null
}
export type FindTenantBrand = (
  context: TenantBrandContext
) => Promise<TenantBrand | null>
