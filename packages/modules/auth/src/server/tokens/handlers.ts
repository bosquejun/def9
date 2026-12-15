import type { AuthHandlers } from "../types.ts"
import { tokensService } from "./service.ts"

export const tokenHandlers: AuthHandlers = {
  createToken: ({ input, authUser, use }) =>
    use(tokensService).create(authUser.id, input),
  async revokeToken({ input, authUser, use }) {
    await use(tokensService).revoke(authUser.id, input.id)
    return { success: true }
  },
}
