import { defaultTenantId } from "@def9/core"

const maxLength = 48

/** "Acme, Inc." reads as "acme-inc". Never holds "_", which every ID does. */
export function slugify(name: string) {
  const slug = name
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+/, "")
    .slice(0, maxLength)
    .replace(/-+$/, "")
  // A name with no Latin letter or digit leaves nothing to read.
  return slug || "organization"
}

/** Whether a tenant a caller names is an organization's ID, not its slug. */
export const isOrganizationId = (tenant: string) =>
  tenant === defaultTenantId || tenant.includes("_")

/**
 * The first slug for the name that no organization has: acme, then acme-2.
 * The default organization's ID is never one, since it would name that one.
 */
export async function freeSlug(
  name: string,
  isTaken: (slug: string) => Promise<boolean>
) {
  const base = slugify(name)
  for (let number = 1; number <= 20; number++) {
    const slug = number === 1 ? base : `${base}-${number}`
    if (slug !== defaultTenantId && !(await isTaken(slug))) return slug
  }
  return `${base}-${crypto.randomUUID().slice(0, 8)}`
}
