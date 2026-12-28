import { combineContracts } from "@def9/core"

import { invites } from "./contract/invites.ts"
import { members } from "./contract/members.ts"
import { organizations } from "./contract/organizations.ts"

export { permissions } from "./contract/permissions.ts"
export { CreatedInvite, InvitePreview } from "./contract/invites.ts"
export { OrganizationForOwner } from "./contract/organizations.ts"
export {
  Invite,
  ManagedOrganization,
  Member,
  Organization,
  OrganizationBrand,
  OrganizationRules,
  OrganizationSummary,
} from "./contract/schemas.ts"

/** The module's public contract, combined from one contract per feature. */
export const contract = combineContracts({
  contracts: { organizations, members, invites },
})
