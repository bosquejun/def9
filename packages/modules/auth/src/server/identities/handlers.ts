import { isService } from "../caller.ts"
import { sessionsService } from "../sessions/service.ts"
import type { AuthHandlers } from "../types.ts"
import { signInProvidersService } from "./providers.ts"
import { identitiesService } from "./service.ts"
import { providerSignInService } from "./sign-in.ts"

export const identityHandlers: AuthHandlers = {
  listSignInProviders({ use }) {
    return use(signInProvidersService).list()
  },
  async startProviderSignIn({ input, authUser, use, session }) {
    const { url, visitor } = await use(providerSignInService).start(input, {
      authUser,
      token: session.token,
    })
    if (visitor) session.set(visitor.token, { expiresAt: visitor.expiresAt })
    return { url }
  },
  async finishProviderSignIn({
    input,
    authUser: caller,
    use,
    session,
    ip,
    userAgent,
    isInvited,
  }) {
    const { authUser, session: started } = await use(
      providerSignInService
    ).finish(
      input,
      { invite: input.invite, isInvited },
      { authUser: caller, token: session.token },
      { ip, userAgent }
    )
    if (started) session.set(started.token, { expiresAt: started.expiresAt })
    return use(sessionsService).describe(authUser)
  },
  getSignInMethods({ authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(identitiesService).methods(authUser.id)
  },
  connectIdentity({ input, authUser, use, session, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(providerSignInService).connect(input, {
      authUser,
      token: session.token,
    })
  },
  removeIdentity({ input, authUser, use, error }) {
    if (isService(authUser)) throw error("SIGN_IN_REQUIRED")
    return use(identitiesService).remove(authUser.id, input.id)
  },
}
