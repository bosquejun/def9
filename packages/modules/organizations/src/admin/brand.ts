import type { TenantBrand, TenantBrandContext } from "@def9/admin-kit"

import { inviteInAddress, inviteQuery } from "./invite.ts"

/**
 * Whose page it is: the open organization's, or while none is open, that of
 * the one an invite link is for.
 */
export async function findBrand({
  tenant,
  queryClient,
  ...module
}: TenantBrandContext): Promise<TenantBrand | null> {
  if (tenant !== null) {
    return (await module.api.getOrganizationBrand({ id: tenant })).data
  }
  const token = inviteInAddress()
  if (!token) return null
  // The page says what the invite is for as well, from the same answer.
  const invite = await queryClient.fetchQuery(inviteQuery(module, token))
  return invite?.organization ?? null
}
