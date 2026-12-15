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
  getSession: ({ authUser, use }) => use(sessionsService).describe(authUser),
  async signOut({ use, session }) {
    await use(sessionsService).end(session.token)
    session.clear()
    return { success: true }
  },
}
