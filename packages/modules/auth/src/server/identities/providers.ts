import { defineService } from "@def9/core/server"

import auth from "../../index.ts"
import {
  SignInProviderError,
  type SignInProvider,
  type SignInProviderClient,
} from "../../sign-in-providers/provider.ts"

/** The one place that asks a sign-in provider for anything. */
export const signInProvidersService = defineService(auth, {
  lifetime: "module",
  setup: ({ options, appError, logger }) => {
    const installed = new Map(
      options.signInWith.map((provider) => [provider.id, provider])
    )
    const clients = new Map<string, Promise<SignInProviderClient>>()

    function find(id: string): SignInProvider {
      const provider = installed.get(id)
      if (provider?.ready) return provider
      throw appError(
        "PROVIDER_NOT_FOUND",
        provider
          ? `${provider.name} isn't set up for sign-in yet.`
          : "People can't sign in with this provider here."
      )
    }

    const emailNotVerified = (name: string) =>
      appError(
        "EMAIL_NOT_VERIFIED",
        `Your ${name} account needs an email address that ${name} has checked.`
      )

    function connect({ id, connect }: SignInProvider) {
      const client = clients.get(id) ?? connect()
      clients.set(id, client)
      return client
    }

    return {
      /** Tells the operator about providers that wait for a client ID and secret. */
      reportMissing() {
        for (const { name, ready, variables } of installed.values()) {
          if (ready) continue
          logger.warn(
            `Nobody can sign in with ${name} yet. Set ${variables.join(" and ")}.`
          )
        }
      },

      /** The providers people can use now. */
      list: () =>
        [...installed.values()]
          .filter(({ ready }) => ready)
          .map(({ id, name }) => ({ id, name })),

      isReady: (id: string) => installed.get(id)?.ready === true,

      /** How to name a provider, even one the app no longer has. */
      describe: (id: string) => ({ id, name: installed.get(id)?.name ?? id }),

      find,
      emailNotVerified,

      async authorizationUrl(
        id: string,
        request: Parameters<SignInProviderClient["authorizationUrl"]>[0]
      ) {
        const client = await connect(find(id))
        return client.authorizationUrl(request)
      },

      /** Asks the provider who someone is, and says no in words the contract has. */
      async readProfile(
        id: string,
        request: Parameters<SignInProviderClient["readProfile"]>[0]
      ) {
        const provider = find(id)
        const client = await connect(provider)
        try {
          return await client.readProfile(request)
        } catch (error) {
          if (!(error instanceof SignInProviderError)) throw error
          if (error.reason === "code_refused") {
            throw appError(
              "SIGN_IN_EXPIRED",
              `${provider.name} no longer accepts this sign-in. Start again.`
            )
          }
          if (error.reason === "email_not_verified") {
            throw emailNotVerified(provider.name)
          }
          logger.error(error.message, {
            ...error.facts,
            ...(error.cause === undefined ? {} : { err: error.cause }),
          })
          throw appError(
            "PROVIDER_UNAVAILABLE",
            `${provider.name} didn't answer as expected. Try again soon.`
          )
        }
      },
    }
  },
})
