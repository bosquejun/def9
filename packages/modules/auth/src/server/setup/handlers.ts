import { sessionsService } from "../sessions/service.ts"
import type { AuthHandlers } from "../types.ts"
import { setupService } from "./service.ts"

export const setupHandlers: AuthHandlers = {
  async getSetup({ use }) {
    return { needed: !(await use(setupService).isDone()) }
  },
  async completeSetup({ input, use, session, ip, userAgent }) {
    const { authUser, session: started } = await use(setupService).complete(
      input,
      { ip, userAgent }
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
}
