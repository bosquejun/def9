import { combineContracts } from "@def9/core"

import { account } from "./contract/account.ts"
import { customers } from "./contract/customers.ts"
import { setup } from "./contract/setup.ts"

export { permissions } from "./contract/permissions.ts"
export {
  Account,
  Customer,
  CustomerDetail,
  CustomerInvoice,
  Interval,
  Invoice,
  InvoiceWithLinks,
  Plan,
  Subscription,
  subscriptionStatuses,
} from "./contract/schemas.ts"
export { PriceProblem, ProviderEvent } from "./contract/setup.ts"

/** The module's public contract, combined from one contract per feature. */
export const contract = combineContracts({
  api: { baseSegment: "billing" },
  contracts: { account, customers, setup },
})
