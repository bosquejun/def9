import { defineService } from "@def9/core/server"

import billing from "../index.ts"
import { ProviderError, type ProviderClient } from "../provider.ts"
import { stateService } from "./state.ts"

/** The one place that asks the payment provider for anything. */
export const providerService = defineService(billing, {
  lifetime: "module",
  setup: ({ options, use, appError, logger }) => {
    const { provider } = options
    const { id, name, ready, live, hearsEvents, variables } = provider
    const memory = use(stateService)
    let connected: Promise<ProviderClient> | undefined

    /** Turns what a provider can't do into an error the contract knows. */
    function refusal(error: unknown) {
      if (!(error instanceof ProviderError)) return error
      const { reason, message, facts } = error
      if (reason === "not_signed") {
        return appError(
          "INVALID_SIGNATURE",
          "The signature doesn't match. Check that the signing secret belongs to this webhook endpoint."
        )
      }
      if (reason === "not_readable") {
        logger.warn("Billing can't read an event", { provider: id, message })
        return appError("EVENT_NOT_READABLE", message)
      }
      logger.error(message, facts)
      return appError(
        "PROVIDER_UNAVAILABLE",
        "The payment service didn't answer as expected. Try again soon."
      )
    }

    const notSetUp = () =>
      appError("BILLING_NOT_SET_UP", "This app can't take payments yet.")

    /** Asks the provider for something, which takes a key. */
    async function call<Result>(
      request: (client: ProviderClient) => Promise<Result>
    ): Promise<Result> {
      if (!ready) {
        logger.warn(
          `Billing has no ${name} key, so nobody can pay. Set ${variables.key}.`
        )
        throw notSetUp()
      }
      connected ??= provider.connect({ memory })
      const client = await connected
      try {
        return await request(client)
      } catch (error) {
        throw refusal(error)
      }
    }

    return {
      name,
      ready,
      live,
      hearsEvents,
      call,
      /** Whom to name to people. */
      about: { id, name },
      isCustomerId: provider.isCustomerId,
      customerUrl: provider.customerUrl,

      /** Whose rows are in use, so another provider's or mode's never mix in. */
      owner: { provider: id, live },
      owned: [
        ["provider", id],
        ["live", live],
      ] as const,

      checkKey: async () =>
        ready ? call((client) => client.checkKey()) : ("missing" as const),

      async readEvent(
        body: string,
        headers: Record<string, string | undefined>
      ) {
        if (ready && !hearsEvents) {
          logger.warn(
            `${name} sent an event, but its signing secret isn't set. Set ${variables.webhookSecret}.`
          )
          throw notSetUp()
        }
        return call((client) => client.readEvent({ body, headers }))
      },
    }
  },
})
