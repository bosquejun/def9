import type { AuthHandlers } from "../types.ts"
import { apiKeysService } from "./service.ts"

export const apiKeyHandlers: AuthHandlers = {
  createApiKey: ({ input, authUser, use }) =>
    use(apiKeysService).create(authUser.id, input),
  async revokeApiKey({ input, authUser, use }) {
    await use(apiKeysService).revoke(authUser.id, input.id)
    return { success: true }
  },
}
