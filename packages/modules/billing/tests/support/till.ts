import type billing from "@def9/billing"

type Options = NonNullable<Parameters<typeof billing>[0]>
type Provider = NonNullable<Options["provider"]>
type Client = Awaited<ReturnType<Provider["connect"]>>
type Subscription = NonNullable<Awaited<ReturnType<Client["readSubscription"]>>>
type Event = NonNullable<Awaited<ReturnType<Client["readEvent"]>>>

/** What each price costs a month, by the name the config uses. */
const amounts: Record<string, number> = {
  pro_monthly: 1900,
  team_monthly: 4900,
}

/**
 * A provider that works unlike Stripe. It has one customer for each email
 * address, so payers can share one, and it switches plans without a page.
 */
export function startTill() {
  const customers = new Map<string, string>()
  const subscriptions = new Map<
    string,
    Subscription & { customer: string; payer: string }
  >()
  const pages = new Map<
    string,
    { customer: string; payer: string; priceId: string }
  >()
  const events: Event[] = []
  const now = () => new Date().toISOString()

  function tell(type: string, customerId: string) {
    const event = {
      id: `till_event_${events.length + 1}`,
      type,
      live: false,
      customerId,
      occurredAt: now(),
    }
    events.push(event)
    return event
  }
  const costOf = (priceId: string) => ({
    priceId,
    productId: `product_${priceId}`,
    amount: amounts[priceId],
  })
  const without = ({
    customer: _customer,
    payer: _payer,
    ...subscription
  }: Subscription & { customer: string; payer: string }) => subscription

  const client: Client = {
    checkKey: async () => "working",
    readPrices: async (references) =>
      Object.fromEntries(
        references.map((reference) => [
          reference,
          reference in amounts
            ? {
                ...costOf(reference),
                active: true,
                currency: "EUR",
                interval: "month",
                intervalCount: 1,
                fixed: true,
              }
            : null,
        ])
      ),
    async createCustomer({ email }) {
      const key = email ?? ""
      const id = customers.get(key) ?? `till_${customers.size + 1}`
      customers.set(key, id)
      return id
    },
    async readCustomer({ customerId, payer }) {
      const known = [...customers].find(([, id]) => id === customerId)
      if (!known) return "unknown"
      return {
        name: null,
        email: known[0],
        subscriptions: [...subscriptions.values()]
          .filter(
            (row) => row.customer === customerId && row.payer === payer.id
          )
          .map(without),
        invoices: [],
      }
    },
    async readSubscription(id) {
      const found = subscriptions.get(id)
      return found ? without(found) : null
    },
    readInvoiceLinks: async () => null,
    async openCheckout({ customerId, payer, priceId }) {
      const url = `https://till.example.test/pay/${pages.size + 1}`
      pages.set(url, { customer: customerId, payer: payer.id, priceId })
      return { url }
    },
    openPortal: async ({ customerId }) => ({
      url: `https://till.example.test/customers/${customerId}`,
    }),
    async changePlan({ subscriptionId, priceId, customerId }) {
      const found = subscriptions.get(subscriptionId)
      if (!found) return null
      Object.assign(found, costOf(priceId))
      tell("changed", customerId)
      return { url: null }
    },
    async cancel({ customerId, payer, when }) {
      const open = [...subscriptions.values()].filter(
        ({ customer, payer: id, status }) =>
          customer === customerId && id === payer.id && status === "active"
      )
      for (const row of open) {
        Object.assign(
          row,
          when === "now"
            ? { status: "canceled", endedAt: now() }
            : { endsAt: row.periodEndsAt }
        )
      }
      return open.length > 0
    },
    async resume(id) {
      const found = subscriptions.get(id)
      if (found?.status !== "active") return false
      found.endsAt = null
      return true
    },
    readEvent: async ({ body }) => JSON.parse(body),
    async *listEvents({ from, until }) {
      for (const event of events) {
        const at = new Date(event.occurredAt)
        if (at >= from && at < until) yield event
      }
    },
  }

  const provider: Provider = {
    id: "till",
    name: "Till",
    ready: true,
    live: false,
    hearsEvents: true,
    variables: { key: "TILL_KEY", webhookSecret: "TILL_SECRET" },
    isCustomerId: (text) => text.startsWith("till_"),
    customerUrl: () => null,
    connect: async () => client,
  }

  return {
    provider,
    customers,
    /** Pays on a page, and returns the event that tells the app. */
    pay(url: string) {
      const page = pages.get(url)
      if (!page) throw new Error(`Till has no page ${url}`)
      const id = `till_subscription_${subscriptions.size + 1}`
      subscriptions.set(id, {
        id,
        customer: page.customer,
        payer: page.payer,
        status: "active",
        ...costOf(page.priceId),
        interval: "month",
        intervalCount: 1,
        currency: "EUR",
        startedAt: now(),
        trialEndsAt: null,
        periodEndsAt: new Date(Date.now() + 30 * 86_400_000).toISOString(),
        endsAt: null,
        endedAt: null,
      })
      return tell("paid", page.customer)
    },
  }
}
