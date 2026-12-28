import {
  list,
  nested,
  newCustomer,
  newId,
  newInvoice,
  newPrice,
  newSubscription,
  periodEnd,
  seconds,
  text,
  type FakeCustomer,
  type FakeEvent,
  type FakeInvoice,
  type FakePrice,
  type FakeSession,
  type FakeSubscription,
  type Params,
  type PriceSettings,
} from "./objects.ts"

type PortalSession = { id: string; customer: string; request: Params }

/** What the stand-in remembers, and what people do on Stripe's own pages. */
export function createStore(origin: () => string, livemode: boolean) {
  const prices = new Map<string, FakePrice>()
  const customers = new Map<string, FakeCustomer>()
  const subscriptions = new Map<string, FakeSubscription>()
  const invoices = new Map<string, FakeInvoice>()
  const sessions = new Map<string, FakeSession>()
  const configurations = new Map<string, Params & { id: string }>()
  const portals = new Map<string, PortalSession>()
  const events: FakeEvent[] = []
  const listeners = new Set<(event: FakeEvent) => void>()
  let numbers = 0

  /** Notes that something happened, as it looks now. */
  function emit(type: string, object: object) {
    const event: FakeEvent = {
      id: newId("evt"),
      object: "event",
      type,
      created: seconds(),
      livemode,
      api_version: "2026-12-16.endive",
      data: { object: structuredClone(object) },
    }
    events.push(event)
    for (const listener of listeners) listener(event)
    return event
  }

  function find<Value>(from: ReadonlyMap<string, Value>, id: string) {
    const found = from.get(id)
    if (!found) throw new Error(`The stand-in for Stripe has no ${id}`)
    return found
  }

  function addPrice(settings: PriceSettings) {
    const price = newPrice(settings)
    prices.set(price.id, price)
    return price
  }

  function bill(
    subscription: FakeSubscription,
    options: { total?: number; status?: string } = {}
  ) {
    numbers += 1
    const invoice = newInvoice(subscription, origin(), {
      ...options,
      number: numbers,
    })
    invoices.set(invoice.id, invoice)
    return invoice
  }

  function subscribe(options: Parameters<typeof newSubscription>[0]) {
    const subscription = newSubscription(options)
    subscriptions.set(subscription.id, subscription)
    const invoice = bill(subscription)
    emit("customer.subscription.created", subscription)
    emit("invoice.finalized", { ...invoice, status: "open" })
    emit("invoice.paid", invoice)
    return subscription
  }

  function end(id: string) {
    const subscription = find(subscriptions, id)
    const now = seconds()
    Object.assign(subscription, {
      status: "canceled",
      canceled_at: subscription.canceled_at ?? now,
      ended_at: now,
    })
    for (const invoice of invoices.values()) {
      const { subscription_details } = invoice.parent
      if (subscription_details.subscription !== id) continue
      invoice.next_payment_attempt = null
    }
    emit("customer.subscription.deleted", subscription)
    return subscription
  }

  return {
    prices,
    customers,
    subscriptions,
    invoices,
    sessions,
    configurations,
    portals,
    events,
    listeners,
    emit,
    addPrice,
    bill,
    subscribe,
    end,

    addCustomer(params: Params) {
      const customer = newCustomer(params)
      customers.set(customer.id, customer)
      return customer
    },

    /** Someone pays on the payment page at this address. */
    pay(url: string) {
      const session = find(sessions, url.split("/").at(-1) ?? "")
      if (session.status !== "open") {
        throw new Error(`The payment page is ${session.status}`)
      }
      const [line] = list(session.request.line_items)
      const details = nested(session.request.subscription_data)
      const trialDays = Number(text(details.trial_period_days) ?? 0)
      session.status = "complete"
      session.url = null
      const subscription = subscribe({
        customer: session.customer,
        price: find(prices, text(nested(line).price) ?? ""),
        trialDays: trialDays || undefined,
        metadata: nested(details.metadata) as Record<string, string>,
      })
      session.subscription = subscription.id
      emit("checkout.session.completed", session)
      return { subscription, returnTo: text(session.request.success_url) ?? "" }
    },

    /** Someone confirms the switch on the portal page at this address. */
    confirmSwitch(url: string) {
      const { request } = find(portals, url.split("/").at(-1) ?? "")
      const flow = nested(request.flow_data)
      const change = nested(flow.subscription_update_confirm)
      const [item] = list(change.items)
      const subscription = find(subscriptions, text(change.subscription) ?? "")
      const price = find(prices, text(nested(item).price) ?? "")
      const [current] = subscription.items.data
      const start = seconds()
      Object.assign(current, {
        price,
        current_period_start: start,
        current_period_end: periodEnd(start, price),
      })
      emit("customer.subscription.updated", subscription)
      emit("invoice.paid", bill(subscription))
      const after = nested(nested(flow.after_completion).redirect)
      return { subscription, returnTo: text(after.return_url) ?? "" }
    },

    /** The next period starts and is paid for. */
    renew(id: string) {
      const subscription = find(subscriptions, id)
      const [item] = subscription.items.data
      item.current_period_start = item.current_period_end
      item.current_period_end = periodEnd(item.current_period_end, item.price)
      subscription.status = "active"
      const invoice = bill(subscription)
      emit("customer.subscription.updated", subscription)
      emit("invoice.paid", invoice)
      return invoice
    },

    /** The next payment fails, and Stripe will try again in three days. */
    failPayment(id: string) {
      const subscription = find(subscriptions, id)
      subscription.status = "past_due"
      const invoice = bill(subscription, { status: "open" })
      invoice.next_payment_attempt = seconds() + 3 * 86_400
      emit("invoice.finalized", { ...invoice, attempt_count: 0 })
      emit("invoice.payment_failed", invoice)
      emit("customer.subscription.updated", subscription)
      return invoice
    },

    /** A payment that failed is tried again, and works or doesn't. */
    retryPayment(invoiceId: string, works: boolean) {
      const invoice = find(invoices, invoiceId)
      const { subscription: id } = invoice.parent.subscription_details
      const subscription = find(subscriptions, id)
      invoice.attempt_count += 1
      if (works) {
        Object.assign(invoice, {
          status: "paid",
          amount_paid: invoice.total,
          amount_remaining: 0,
          next_payment_attempt: null,
        })
        invoice.status_transitions.paid_at = seconds()
        subscription.status = "active"
        emit("invoice.paid", invoice)
        emit("customer.subscription.updated", subscription)
      } else {
        emit("invoice.payment_failed", invoice)
      }
      return invoice
    },

    /** Stripe gives up on a payment, as the account's settings say. */
    giveUp(id: string, status: "unpaid" | "canceled") {
      if (status === "canceled") return end(id)
      const subscription = find(subscriptions, id)
      subscription.status = status
      emit("customer.subscription.updated", subscription)
      return subscription
    },

    deleteCustomer(id: string) {
      const customer = find(customers, id)
      for (const subscription of subscriptions.values()) {
        if (subscription.customer !== id) continue
        if (subscription.status !== "canceled") end(subscription.id)
      }
      customer.deleted = true
      emit("customer.deleted", customer)
    },
  }
}
export type FakeStore = ReturnType<typeof createStore>
