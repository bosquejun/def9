import {
  tenantBrandSchema,
  type ModuleAdmin,
  type TenantBrand,
} from "@def9/admin-kit/host"
import type { QueryClient } from "@tanstack/react-query"

const lastBrandKey = "def9-admin-brand"
/** How long a page waits for its brand, as nobody can sign in meanwhile. */
const patienceMs = 5000

/**
 * The brand of the page this tab showed last, or null for the app's own. The
 * page people come back to from Google keeps it, as its address names no
 * tenant.
 */
export function lastBrand(): TenantBrand | null {
  try {
    const saved = sessionStorage.getItem(lastBrandKey)
    return tenantBrandSchema.nullable().parse(JSON.parse(saved ?? "null"))
  } catch {
    return null
  }
}

function rememberBrand(brand: TenantBrand | null) {
  try {
    sessionStorage.setItem(lastBrandKey, JSON.stringify(brand))
  } catch {
    // Without storage, people come back to a page with the app's own brand.
  }
}

const tooLate = () =>
  new Promise<never>((_, reject) => {
    setTimeout(() => reject(new Error("The brand took too long")), patienceMs)
  })

/**
 * Finds whose name and logo the page carries, or null for the app's own. It
 * needs no session, so it runs along with the access check.
 */
export function createBrandQuery({
  tenants,
  tenant,
  api,
  queryClient,
}: {
  tenants: ({ id: string } & Pick<TenantScreens, "brand">) | undefined
  tenant: string | null
  /** The client of the module that provides tenants. */
  api: unknown
  queryClient: QueryClient
}) {
  // Under the module's ID, so that saving a new name or logo loads it again.
  const queryKey = [tenants?.id ?? "def9-admin", "brand"]
  return {
    queryKey,
    async queryFn(): Promise<TenantBrand | null> {
      let brand = queryClient.getQueryData<TenantBrand | null>(queryKey) ?? null
      try {
        const found =
          tenants?.brand &&
          (await Promise.race([
            tenants.brand({ id: tenants.id, api, queryClient, tenant }),
            tooLate(),
          ]))
        brand = tenantBrandSchema.nullable().parse(found ?? null)
      } catch {
        // For an unknown address this is the app's own. A later lookup that
        // fails, such as while offline, keeps the one that was found before.
      }
      rememberBrand(brand)
      return brand
    },
    staleTime: Number.POSITIVE_INFINITY,
    meta: { public: true },
  }
}

type TenantScreens = NonNullable<ModuleAdmin["tenants"]>
export type BrandQuery = ReturnType<typeof createBrandQuery>
