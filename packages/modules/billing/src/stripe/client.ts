import type { ProviderClient } from "../provider.ts"
import { checkoutCalls } from "./checkout.ts"
import { openConnection } from "./connection.ts"
import { customerCalls } from "./customers.ts"
import type { StripeOptions } from "./options.ts"
import { portalCalls, type Memory } from "./portal.ts"
import { priceCalls } from "./prices.ts"
import { eventCalls } from "./webhook.ts"

/** Everything billing asks of Stripe. */
export function connectStripe(
  options: StripeOptions,
  memory: Memory
): ProviderClient {
  const { secretKey, webhookSecret, apiUrl } = options
  if (!secretKey) throw new Error("Expected a Stripe key")
  const connection = openConnection(secretKey, apiUrl)
  return {
    checkKey: connection.checkKey,
    ...priceCalls(connection),
    ...customerCalls(connection),
    ...checkoutCalls(connection, options),
    ...portalCalls(connection, options, memory),
    ...eventCalls(connection, webhookSecret),
  }
}
