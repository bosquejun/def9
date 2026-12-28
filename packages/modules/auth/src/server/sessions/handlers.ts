import { isService } from "../caller.ts"
import type { AuthHandlers } from "../types.ts"
import { sessionsService } from "./service.ts"
import { signInService } from "./sign-in.ts"

export const sessionHandlers: AuthHandlers = {
  async getSignUp({ use }) {
    return { open: await use(signInService).signUpOpen() }
  },
  async signUp({
    input: { invite, ...input },
    use,
    session,
    ip,
    userAgent,
    isInvited,
  }) {
    const { authUser, session: started } = await use(signInService).signUp(
      input,
      { invite, isInvited },
      { ip, userAgent }
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
  async signIn({ input, use, session, ip, userAgent }) {
    const { authUser, session: started } = await use(signInService).signIn(
      input.email,
      input.password,
      { ip, userAgent }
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
  listSessions({ authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(sessionsService).list(authUser.id, session.token)
  },
  async revokeSession({ input, authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    const { id, wasCurrent } = await use(sessionsService).revoke(
      authUser.id,
      input.id,
      session.token
    )
    if (wasCurrent) session.clear()
    return { id }
  },
  async revokeOtherSessions({ authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    const revoked = await use(sessionsService).endAll(
      authUser.id,
      session.token
    )
    return { revoked }
  },
}
