import { sessionsService } from "../sessions/service.ts"
import type { AuthHandlers } from "../types.ts"
import { passwordsService } from "./service.ts"

export const passwordHandlers: AuthHandlers = {
  async changePassword({ input, authUser, use, session }) {
    await use(passwordsService).change(authUser.id, input, session.token)
    return { success: true }
  },
  createResetToken: ({ input, authUser, use }) =>
    use(passwordsService).createResetToken(authUser.id, input.userId),
  async resetPassword({ input, use, session }) {
    const { authUser, session: started } = await use(passwordsService).reset(
      input.token,
      input.password
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
}
