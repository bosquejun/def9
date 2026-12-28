import { isService } from "../caller.ts"
import { tenantIdOf } from "../tenant.ts"
import type { AuthHandlers } from "../types.ts"
import { apiKeysService } from "./service.ts"

// A stolen key that could make or revoke keys would outlive its own revocation.
export const apiKeyHandlers: AuthHandlers = {
  listApiKeys({ input, authUser, tenant, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(apiKeysService).list(tenantIdOf(tenant), input.pagination)
  },
  createApiKey({ input, authUser, tenant, canGrantRoles, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(apiKeysService).create(
      { creatorId: authUser.id, tenantId: tenantIdOf(tenant), canGrantRoles },
      input
    )
  },
  async revokeApiKey({ input, authUser, tenant, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    await use(apiKeysService).revoke(tenantIdOf(tenant), input.id)
    return { success: true }
  },
}
