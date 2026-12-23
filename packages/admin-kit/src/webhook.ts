import type { Contract } from "@def9/core"
import { listOperations } from "@def9/core/adapters"
import { createRouteTable } from "@def9/http/routes"

import { useModule } from "./context.ts"

type WebhookName<Operations> = {
  [Name in keyof Operations]: Operations[Name] extends { webhook: object }
    ? Name
    : never
}[keyof Operations] &
  string

/**
 * The full address of a module's webhook, for a setup screen to show, such as
 * https://app.example.com/api/v1/billing/webhooks/payments. It starts with the
 * address the admin was opened at, so on localhost no other service reaches it.
 * @param name The webhook's name in the contract.
 */
export function useWebhookUrl<const Definition extends Contract>(
  contract: Definition,
  name: WebhookName<Definition["operations"]>
) {
  const { id } = useModule(contract)
  const { byOperation } = createRouteTable(listOperations(id, contract))
  const route = byOperation.get(name)
  if (!route) throw new Error(`Module ${id} has no webhook named ${name}`)
  return window.location.origin + route.pathname
}
