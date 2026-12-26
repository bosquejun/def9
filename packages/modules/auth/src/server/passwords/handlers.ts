import { isService } from "../caller.ts"
import { sessionsService } from "../sessions/service.ts"
import type { AuthHandlers } from "../types.ts"
import { passwordsService } from "./service.ts"

export const passwordHandlers: AuthHandlers = {
  async changePassword({ input, authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    await use(passwordsService).change(authUser.id, input, session.token)
    return { success: true }
  },
  async setPassword({ input, authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    await use(passwordsService).setFirst(
      { authUser, token: session.token },
      input.password
    )
    return { success: true }
  },
  createResetToken({ input, authUser, use, error }) {
    // A stolen key could otherwise turn itself into a user's password.
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(passwordsService).createResetToken(authUser.id, input.userId)
  },
  async resetPassword({ input, use, session, ip, userAgent }) {
    const { authUser, session: started } = await use(passwordsService).reset(
      input.token,
      input.password,
      { ip, userAgent }
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
}
