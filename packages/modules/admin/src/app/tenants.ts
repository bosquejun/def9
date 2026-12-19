const lastTenantKey = "def9-admin-tenant"

/**
 * Reads the open tenant from the address, as in /admin/o/org_8fK2…/feedback,
 * and the path the admin's own pages sit under.
 */
export function tenantAddress(path: string, tenants: boolean) {
  if (!tenants) return { tenant: null, base: path }
  const rest = window.location.pathname.slice(path.length)
  const match = /^\/o\/([^/]+)/.exec(rest)
  if (!match) return { tenant: null, base: path }
  const tenant = decodeURIComponent(match[1])
  return { tenant, base: `${path}/o/${match[1]}` }
}

/** The tenant opened last on this device, so the admin can return to it. */
export function lastTenant() {
  try {
    return localStorage.getItem(lastTenantKey)
  } catch {
    return null
  }
}

export function rememberTenant(id: string) {
  try {
    localStorage.setItem(lastTenantKey, id)
  } catch {
    // Private windows may refuse storage, which only costs the shortcut.
  }
}
