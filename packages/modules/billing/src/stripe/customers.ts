import { isOpen, isPaidUp, type ProviderClient } from "../provider.ts"
import type { Connection } from "./connection.ts"
import { fingerprint } from "./hash.ts"
import { toInvoices, toSubscription } from "./translate.ts"

/**
 * Stripe makes a customer for every payer, so none is shared, and everything
 * a customer has belongs to its payer.
 */
export function customerCalls({
  call,
  find,
}: Connection): Pick<
  ProviderClient,
  | "createCustomer"
  | "readCustomer"
  | "readSubscription"
  | "readInvoiceLinks"
  | "cancel"
  | "resume"
> {
  /** Closes payment pages someone may have open, so nobody pays there later. */
  async function closePages(customer: string) {
    const pages = await find((api) =>
      api.checkout.sessions.list({ customer, status: "open", limit: 100 })
    )
    await Promise.all(
      (pages?.data ?? []).map(({ id }) =>
        call((api) => api.checkout.sessions.expire(id))
      )
    )
  }

  return {
    async createCustomer({ payer, name, email, attempt }) {
      const details = {
        name: name ?? undefined,
        email: email ?? undefined,
        metadata: { def9_customer: payer.id, def9_type: payer.type },
      }
      // Two requests at once ask for the same customer, so Stripe makes one.
      const idempotencyKey = fingerprint(["customer", details, attempt])
      const { id } = await call((api) =>
        api.customers.create(details, { idempotencyKey })
      )
      return id
    },

    async readCustomer({ customerId }) {
      const customer = await find((api) => api.customers.retrieve(customerId))
      if (!customer) return "unknown"
      if (customer.deleted) return "deleted"
      const owned = { customer: customerId, limit: 100 }
      const [found, billed] = await Promise.all([
        call((api) => api.subscriptions.list({ ...owned, status: "all" })),
        call((api) => api.invoices.list(owned)),
      ])
      return {
        name: customer.name ?? null,
        email: customer.email ?? null,
        subscriptions: found.data.map(toSubscription),
        invoices: billed.data.flatMap(toInvoices),
      }
    },

    async readSubscription(id) {
      const found = await find((api) => api.subscriptions.retrieve(id))
      return found && toSubscription(found)
    },

    async readInvoiceLinks(id) {
      const found = await find((api) => api.invoices.retrieve(id))
      return (
        found && {
          url: found.hosted_invoice_url ?? null,
          pdf: found.invoice_pdf ?? null,
        }
      )
    },

    async cancel({ customerId, when }) {
      if (when === "now") await closePages(customerId)
      const found = await find((api) =>
        // Without a status, Stripe lists the ones that haven't ended.
        api.subscriptions.list({ customer: customerId, limit: 100 })
      )
      const open = (found?.data ?? []).map(toSubscription).filter(isOpen)
      await Promise.all(
        open.map((subscription) => {
          const { id, endsAt } = subscription
          if (when === "now" || !isPaidUp(subscription)) {
            return find((api) => api.subscriptions.cancel(id))
          }
          // It may be set to end already, even sooner than its period.
          if (endsAt) return
          return find((api) =>
            api.subscriptions.update(id, { cancel_at_period_end: true })
          )
        })
      )
      return open.length > 0
    },

    async resume(id) {
      const found = await find((api) => api.subscriptions.retrieve(id))
      if (!found || !isOpen(toSubscription(found))) return false
      if (found.cancel_at_period_end) {
        await call((api) =>
          api.subscriptions.update(id, { cancel_at_period_end: false })
        )
      } else if (found.cancel_at) {
        await call((api) => api.subscriptions.update(id, { cancel_at: "" }))
      }
      return true
    },
  }
}
