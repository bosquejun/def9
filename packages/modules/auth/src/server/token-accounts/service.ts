import type { AuthUser } from "@def9/core"
import { AppError, defineService } from "@def9/core/server"

import auth from "../../index.ts"
import {
  SignInProviderError,
  type ProviderTokensClient,
  type TokenAccount,
} from "../../sign-in-providers/provider.ts"
import { identitiesService } from "../identities/service.ts"
import type { Invitation } from "../sessions/admission.ts"
import { sessionsService, type Caller } from "../sessions/service.ts"
import { setupService } from "../setup/service.ts"

/** How long to remember that someone can't have an account, in place of asking again. */
const refusedMs = 60_000

/** Someone new without an invite. */
const uninvited: Invitation = { isInvited: async () => false }

/** Finds the accounts of people who bring a token from a provider, such as Clerk. */
export const tokenAccountsService = defineService(auth, {
  lifetime: "module",
  setup: ({ options, appError, logger, use }) => {
    const service = options.signInWith.find(({ tokens }) => tokens)
    const tokens = service?.tokens
    const identities = use(identitiesService)
    const sessions = use(sessionsService)
    const setup = use(setupService)
    let client: Promise<ProviderTokensClient> | undefined
    /** People being let in now, or refused a moment ago, by the service's ID. */
    const arrivals = new Map<
      string,
      { user: Promise<AuthUser | null>; until: number }
    >()

    function installed() {
      if (service && tokens?.ready) return { ...service, tokens }
      throw appError(
        "PROVIDER_NOT_FOUND",
        service
          ? `${service.name} isn't set up for this app yet.`
          : "This app takes no tokens from another sign-in service."
      )
    }

    async function verify(token: string) {
      const { tokens } = installed()
      return (await (client ??= tokens.connect())).verify(token)
    }

    /** Finds someone's account, or makes them one. */
    async function open(account: TokenAccount, invitation: Invitation) {
      const { id, signUp } = installed()
      const known = await identities.findUser(id, account.id)
      if (known) return known
      await setup.requireDone()
      const { authUser } = await identities.signIn(
        id,
        await account.readProfile(),
        { invitation, open: signUp }
      )
      return authUser
    }

    /** Lets someone new in, and remembers for a while when that's refused. */
    function arrive(account: TokenAccount) {
      const now = Date.now()
      const earlier = arrivals.get(account.id)
      if (earlier && earlier.until > now) return earlier.user
      for (const [id, { until }] of arrivals) {
        if (until <= now) arrivals.delete(id)
      }
      const user = open(account, uninvited).then(
        (authUser) => {
          arrivals.delete(account.id)
          return authUser
        },
        (error: unknown) => {
          const refusal =
            error instanceof AppError
              ? error.code
              : error instanceof SignInProviderError &&
                  error.reason !== "unavailable"
                ? error.reason
                : undefined
          if (!refusal) {
            arrivals.delete(account.id)
            throw error
          }
          logger.warn(
            `Someone who signed in with ${installed().name} has no account here`,
            { reason: refusal, providerUserId: account.id }
          )
          return null
        }
      )
      arrivals.set(account.id, { user, until: now + refusedMs })
      return user
    }

    /** Runs what a caller asked for, and says no in words the contract has. */
    async function answering<Result>(
      run: (account: TokenAccount) => Promise<Result>,
      token: string
    ) {
      const { name } = installed()
      const invalid = () =>
        appError(
          "INVALID_TOKEN",
          `${name} didn't issue this token, or it has expired.`
        )
      try {
        const account = await verify(token)
        if (!account) throw invalid()
        return await run(account)
      } catch (error) {
        if (!(error instanceof SignInProviderError)) throw error
        if (error.reason === "code_refused") throw invalid()
        logger.error(error.message, {
          ...error.facts,
          ...(error.cause === undefined ? {} : { err: error.cause }),
        })
        throw appError(
          "PROVIDER_UNAVAILABLE",
          `${name} didn't answer as expected. Try again soon.`
        )
      }
    }

    return {
      /**
       * Who a request with this token is from, or null. It creates an account
       * for someone new. When the service can't be asked it throws, because
       * null would tell people who are signed in that they aren't.
       */
      async resolve(token: string) {
        if (!service || !tokens?.ready) return null
        const account = await verify(token)
        if (!account) return null
        const known = await identities.findUser(service.id, account.id)
        if (known) return known
        if (!service.signUp || !(await setup.isDone())) return null
        return arrive(account)
      },

      /** Does the same for someone who asks, and tells them why when it can't. */
      open: (token: string, invitation: Invitation) =>
        answering((account) => open(account, invitation), token),

      /** Adds the account behind the token to the caller's own. */
      async connect(token: string, caller: Caller) {
        // Checked first, so nobody else makes the app ask the service.
        const { authUser } = await sessions.requireRecent(caller)
        await answering(
          async (account) =>
            identities.connect(
              installed().id,
              await account.readProfile(),
              caller
            ),
          token
        )
        return identities.methods(authUser.id)
      },
    }
  },
})
