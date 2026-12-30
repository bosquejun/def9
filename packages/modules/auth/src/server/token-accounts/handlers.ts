import { isService } from "../caller.ts"
import { sessionsService } from "../sessions/service.ts"
import type { AuthHandlers } from "../types.ts"
import { tokenAccountsService } from "./service.ts"

export const tokenAccountHandlers: AuthHandlers = {
  async openTokenAccount({ input: { token, invite }, use, isInvited }) {
    const authUser = await use(tokenAccountsService).open(token, {
      invite,
      isInvited,
    })
    return use(sessionsService).describe(authUser)
  },
  connectTokenAccount({ input, authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(tokenAccountsService).connect(input.token, {
      authUser,
      token: session.token,
    })
  },
}
