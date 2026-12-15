import { combineContracts } from "def9"

import { passwords } from "./contract/passwords.ts"
import { roles } from "./contract/roles.ts"
import { User } from "./contract/schemas.ts"
import { sessions } from "./contract/sessions.ts"
import { setup } from "./contract/setup.ts"
import { tokens } from "./contract/tokens.ts"
import { users } from "./contract/users.ts"

export { permissions } from "./contract/permissions.ts"
export { Permission, Role, RolePermissions } from "./contract/roles.ts"
export { Session, User } from "./contract/schemas.ts"
export { ApiToken } from "./contract/tokens.ts"

/** The module's public contract, combined from one contract per feature. */
export const contract = combineContracts({
  api: { baseSegment: "auth" },
  entity: User,
  contracts: { setup, sessions, passwords, tokens, users, roles },
})
