import { defaultTenantId } from "@def9/core"

import { maxSlugLength } from "../../contract/slug.ts"

/** Whether a tenant a caller names is an organization's ID, not its slug. */
export const isOrganizationId = (tenant: string) =>
  tenant === defaultTenantId || tenant.includes("_")

/** Adds an ending, and shortens the rest when the slug gets too long. */
function withEnding(slug: string, ending: string) {
  const start = slug.slice(0, maxSlugLength - ending.length - 1)
  return `${start.replace(/-+$/, "")}-${ending}`
}

/**
 * The first slug like this one that no organization has: acme, then acme-2.
 * The default organization's ID is never one, since it would name that one.
 */
export async function freeSlug(
  wanted: string,
  isTaken: (slug: string) => Promise<boolean>
) {
  for (let number = 1; number <= 20; number++) {
    const slug = number === 1 ? wanted : withEnding(wanted, String(number))
    if (slug !== defaultTenantId && !(await isTaken(slug))) return slug
  }
  return withEnding(wanted, crypto.randomUUID().slice(0, 8))
}
