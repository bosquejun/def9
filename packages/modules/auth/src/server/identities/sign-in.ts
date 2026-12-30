import { ipGroup } from "@def9/core"
import { defineService } from "@def9/core/server"

import auth from "../../index.ts"
import { createSessionToken } from "../secrets.ts"
import type { Invitation } from "../sessions/admission.ts"
import {
  sessionsService,
  type Caller,
  type Client,
} from "../sessions/service.ts"
import { setupService } from "../setup/service.ts"
import { signInProvidersService } from "./providers.ts"
import { identitiesService } from "./service.ts"
import { createState, flowSecrets, readState, stateMinutes } from "./state.ts"

type Destination = { provider: string; returnTo: string }

/** Sends people to a provider and signs them in when they come back. */
export const providerSignInService = defineService(auth, {
  lifetime: "module",
  setup: ({ appError, rateLimit, use }) => {
    const providers = use(signInProvidersService)
    const identities = use(identitiesService)
    const sessions = use(sessionsService)
    const setup = use(setupService)

    async function open(token: string, flow: Destination, connect: boolean) {
      const { provider, returnTo } = flow
      const state = createState(token, { provider, returnTo, connect })
      const { codeChallenge, nonce } = flowSecrets(token, state)
      const url = await providers.authorizationUrl(provider, {
        returnTo,
        state,
        codeChallenge,
        nonce,
      })
      return { url }
    }

    return {
      /**
       * Starts a sign-in. A visitor's browser gets a token of its own to keep
       * until they are back, which isn't a session and gives access to nothing.
       */
      async start(flow: Destination, { authUser, token }: Caller) {
        sessions.requireEnabled()
        await setup.requireDone()
        // Someone who is signed in stays so while they're away.
        if (authUser && token) {
          return { ...(await open(token, flow, false)), visitor: undefined }
        }
        const visitor = createSessionToken().token
        const expiresAt = new Date(
          Date.now() + stateMinutes * 60_000
        ).toISOString()
        return {
          ...(await open(visitor, flow, false)),
          visitor: { token: visitor, expiresAt },
        }
      },

      /** Starts connecting an account to the caller's own. */
      async connect(flow: Destination, caller: Caller) {
        sessions.requireEnabled()
        const { token } = await sessions.requireRecent(caller)
        return open(token, flow, true)
      },

      /**
       * Finishes what this browser started. The state only proves which browser
       * that was, whose owner could have written it, so every rule is checked here.
       */
      async finish(
        { state, code }: { state: string; code: string },
        invitation: Invitation,
        caller: Caller,
        client: Client
      ) {
        sessions.requireEnabled()
        await setup.requireDone()
        const { token } = caller
        const flow = token ? readState(token, state) : null
        if (!token || !flow) {
          throw appError(
            "SIGN_IN_EXPIRED",
            "This sign-in took too long, was finished already or began in another browser. Start again."
          )
        }
        const { provider, returnTo, connect } = flow
        const { signUp } = providers.find(provider)
        // Their sign-in was recent when they left, and may have aged since.
        if (connect) await sessions.requireRecent(caller, stateMinutes)
        // Each try makes the app ask the provider, so only so many may fail.
        const attempt = await rateLimit.attempt(
          client.ip === undefined
            ? []
            : [
                {
                  name: "provider-sign-in",
                  key: ipGroup(client.ip),
                  max: 50,
                  window: "15m",
                },
              ]
        )
        const { codeVerifier, nonce } = flowSecrets(token, state)
        const profile = await providers.readProfile(provider, {
          returnTo,
          code,
          codeVerifier,
          nonce,
        })
        const signedIn = connect
          ? await identities.connect(provider, profile, caller)
          : await identities.signIn(provider, profile, {
              invitation,
              client,
              open: signUp,
            })
        await attempt.succeeded()
        return signedIn
      },
    }
  },
})
