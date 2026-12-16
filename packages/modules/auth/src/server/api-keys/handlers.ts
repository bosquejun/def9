import { isService } from "../caller.ts"
import type { AuthHandlers } from "../types.ts"
import { apiKeysService } from "./service.ts"

// A stolen key that could make or revoke keys would outlive its own revocation.
export const apiKeyHandlers: AuthHandlers = {
  listApiKeys({ input, authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(apiKeysService).list(input.pagination)
  },
  createApiKey({ input, authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(apiKeysService).create(authUser.id, input)
  },
  async revokeApiKey({ input, authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    await use(apiKeysService).revoke(input.id)
    return { success: true }
  },
}
