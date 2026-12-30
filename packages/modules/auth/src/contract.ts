import { combineContracts } from "@def9/core"

import { identities } from "./contract/identities.ts"
import { passwords } from "./contract/passwords.ts"
import { roles } from "./contract/roles.ts"
import { User } from "./contract/schemas.ts"
import { sessions } from "./contract/sessions.ts"
import { setup } from "./contract/setup.ts"
import { apiKeys } from "./contract/api-keys.ts"
import { tokenAccounts } from "./contract/token-accounts.ts"
import { users } from "./contract/users.ts"

export {
  Identity,
  SignInMethods,
  SignInProvider,
} from "./contract/identities.ts"
export { permissions } from "./contract/permissions.ts"
export { Permission, Role, RolePermissions } from "./contract/roles.ts"
export { Session, User } from "./contract/schemas.ts"
export { SignedInSession } from "./contract/sessions.ts"
export { ApiKey } from "./contract/api-keys.ts"

/** The module's public contract, combined from one contract per feature. */
export const contract = combineContracts({
  api: { baseSegment: "auth" },
  entity: User,
  contracts: {
    setup,
    sessions,
    identities,
    tokenAccounts,
    passwords,
    apiKeys,
    users,
    roles,
  },
})
