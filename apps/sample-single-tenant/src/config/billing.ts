import auth from "@def9/auth"
import billing from "@def9/billing"
import { on } from "@def9/core"

// Without this, Stripe keeps charging someone whose account is gone.
export const cancelRemovedUser = on(auth.contract.events.userRemoved, {
  name: "cancelRemovedUser",
  run: async ({ id }, { api }) => {
    await api(billing).cancelCustomer({ id, when: "now" })
  },
})
