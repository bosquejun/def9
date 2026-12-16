import { isService } from "../caller.ts"
import type { AuthHandlers } from "../types.ts"
import { sessionsService } from "./service.ts"
import { signInService } from "./sign-in.ts"

export const sessionHandlers: AuthHandlers = {
  async signUp({ input, use, session }) {
    const { authUser, session: started } =
      await use(signInService).signUp(input)
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
  async signIn({ input, use, session, ip }) {
    const { authUser, session: started } = await use(signInService).signIn(
      input.email,
      input.password,
      ip
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
  getSession({ authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(sessionsService).describe(authUser)
  },
  async signOut({ authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    await use(sessionsService).end(session.token)
    session.clear()
    return { success: true }
  },
}
