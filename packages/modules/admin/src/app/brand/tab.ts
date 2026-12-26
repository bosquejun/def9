import { initials, useTenant, type TenantBrand } from "@def9/admin-kit"
import { useEffect } from "react"

import { useShell } from "../shell/context.ts"

/** Names the browser tab after the page, and then after whose page it is. */
export function useTabTitle(page?: string | false) {
  const { title } = useShell()
  const { brand } = useTenant()
  const owner = brand?.name ?? title
  useEffect(() => {
    document.title = page ? `${page} · ${owner}` : owner
  }, [page, owner])
}

/** A tenant without a logo gets its first initial, in the app's own colors. */
function initialIcon(name: string) {
  const style = getComputedStyle(document.documentElement)
  const color = (token: string) => style.getPropertyValue(token).trim()
  const [letter = ""] = initials(name)
  // As a number, since a name can start with a character that XML reserves.
  const text = `&#${letter.codePointAt(0) ?? 32};`
  return `data:image/svg+xml,${encodeURIComponent(
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="6" fill="${color("--primary")}"/><text x="16" y="16" dy=".36em" text-anchor="middle" font-family="system-ui,sans-serif" font-size="20" font-weight="600" fill="${color("--primary-foreground")}">${text}</text></svg>`
  )}`
}

/** Shows a tenant's logo in the browser tab, in place of the app's icon. */
export function useTabIcon(brand: TenantBrand | null) {
  useEffect(() => {
    const link = document.querySelector<HTMLLinkElement>('link[rel="icon"]')
    if (!brand || !link) return
    const { href, type } = link
    link.removeAttribute("type")
    link.href = brand.logo ?? initialIcon(brand.name)
    return () => {
      link.type = type
      link.href = href
    }
  }, [brand])
}
