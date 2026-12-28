import {
  list,
  newId,
  nested,
  seconds,
  text,
  type FakeSession,
  type Params,
} from "./objects.ts"
import type { FakeStore } from "./store.ts"

/** An answer in the form Stripe gives when it refuses a request. */
export class StripeRefusal extends Error {
  readonly status: number
  readonly error: { type: string; code?: string; message: string }

  constructor(status: number, error: StripeRefusal["error"]) {
    super(error.message)
    this.status = status
    this.error = error
  }
}

const missing = (what: string, id: string) =>
  new StripeRefusal(404, {
    type: "invalid_request_error",
    code: "resource_missing",
    message: `No such ${what}: '${id}'`,
  })

const invalid = (message: string) =>
  new StripeRefusal(400, { type: "invalid_request_error", message })

type Request = { params: Params; id: string; origin: string }
type Route = [
  method: string,
  path: RegExp,
  answer: (store: FakeStore, request: Request) => unknown,
]

function get<Value>(
  from: ReadonlyMap<string, Value>,
  what: string,
  id: string
) {
  const found = from.get(id)
  if (!found) throw missing(what, id)
  return found
}

/** A page of a list, the newest first. */
function listed<Value extends { id: string }>(
  values: Iterable<Value>,
  params: Params
) {
  const all = [...values].reverse()
  const after = text(params.starting_after)
  const start = after ? all.findIndex(({ id }) => id === after) + 1 : 0
  const limit = Number(text(params.limit) ?? 10)
  if (limit < 1 || limit > 100) throw invalid("Invalid limit")
  const data = all.slice(start, start + limit)
  return {
    object: "list",
    data,
    has_more: start + limit < all.length,
    url: "/v1/list",
  }
}

const settle = <Value extends { deleted?: true; id: string }>(value: Value) =>
  value.deleted ? { id: value.id, object: "customer", deleted: true } : value

/** The customer of a list, which Stripe refuses once it is deleted. */
function customerOf(store: FakeStore, params: Params) {
  const id = text(params.customer) ?? ""
  const customer = get(store.customers, "customer", id)
  if (customer.deleted) throw missing("customer", id)
  return id
}

export const routes: Route[] = [
  [
    "GET",
    /^\/v1\/prices$/,
    (store, { params }) => {
      const keys = list(params.lookup_keys)
      if (keys.length > 10) throw invalid("Too many lookup keys")
      const found = [...store.prices.values()].filter(
        ({ lookup_key }) => !keys.length || keys.includes(lookup_key ?? "")
      )
      return listed(found, params)
    },
  ],
  [
    "GET",
    /^\/v1\/prices\/(\w+)$/,
    (store, { id }) => get(store.prices, "price", id),
  ],
  [
    "POST",
    /^\/v1\/customers$/,
    (store, { params }) => store.addCustomer(params),
  ],
  [
    "GET",
    /^\/v1\/customers\/(\w+)$/,
    (store, { id }) => settle(get(store.customers, "customer", id)),
  ],
  [
    "GET",
    /^\/v1\/subscriptions$/,
    (store, { params }) => {
      const customer = customerOf(store, params)
      const all = text(params.status) === "all"
      const found = [...store.subscriptions.values()].filter(
        (row) => row.customer === customer && (all || row.status !== "canceled")
      )
      return listed(found, params)
    },
  ],
  [
    "GET",
    /^\/v1\/subscriptions\/(\w+)$/,
    (store, { id }) => get(store.subscriptions, "subscription", id),
  ],
  [
    "POST",
    /^\/v1\/subscriptions\/(\w+)$/,
    (store, { id, params }) => {
      const subscription = get(store.subscriptions, "subscription", id)
      if (subscription.status === "canceled") {
        throw invalid("A canceled subscription can only update its details")
      }
      const [item] = subscription.items.data
      const atEnd = text(params.cancel_at_period_end)
      if (atEnd !== undefined) {
        subscription.cancel_at_period_end = atEnd === "true"
        subscription.cancel_at =
          atEnd === "true" ? item.current_period_end : null
        subscription.canceled_at = atEnd === "true" ? seconds() : null
      }
      if (params.cancel_at === "") {
        subscription.cancel_at = null
        subscription.canceled_at = null
      }
      store.emit("customer.subscription.updated", subscription)
      return subscription
    },
  ],
  [
    "DELETE",
    /^\/v1\/subscriptions\/(\w+)$/,
    (store, { id }) => {
      const subscription = get(store.subscriptions, "subscription", id)
      if (subscription.status === "canceled") throw missing("subscription", id)
      return store.end(id)
    },
  ],
  [
    "GET",
    /^\/v1\/invoices$/,
    (store, { params }) => {
      const customer = customerOf(store, params)
      const found = [...store.invoices.values()].filter(
        (row) => row.customer === customer
      )
      return listed(found, params)
    },
  ],
  [
    "GET",
    /^\/v1\/invoices\/(\w+)$/,
    (store, { id }) => get(store.invoices, "invoice", id),
  ],
  [
    "GET",
    /^\/v1\/checkout\/sessions\/([\w-]+)$/,
    (store, { id }) => {
      const session = get(store.sessions, "checkout session", id)
      const subscription = session.subscription
        ? store.subscriptions.get(session.subscription)
        : null
      const invoice = subscription
        ? [...store.invoices.values()].find(
            (row) =>
              row.parent.subscription_details.subscription === subscription.id
          )
        : null
      return {
        ...session,
        mode: session.request.mode,
        client_reference_id: session.request.client_reference_id,
        subscription,
        invoice,
        amount_total: invoice?.total,
        payment_status: invoice?.status === "paid" ? "paid" : "unpaid",
      }
    },
  ],
  [
    "GET",
    /^\/v1\/checkout\/sessions$/,
    (store, { params }) => {
      const customer = customerOf(store, params)
      const status = text(params.status)
      const found = [...store.sessions.values()].filter(
        (row) => row.customer === customer && (!status || row.status === status)
      )
      return listed(found, params)
    },
  ],
  [
    "POST",
    /^\/v1\/checkout\/sessions$/,
    (store, { params, origin }) => {
      const customer = customerOf(store, params)
      const [line] = list(params.line_items)
      const price = get(store.prices, "price", text(nested(line).price) ?? "")
      if (!price.active) throw invalid("The price specified is inactive.")
      const id = newId("cs_test")
      const session: FakeSession = {
        id,
        object: "checkout.session",
        customer,
        status: "open",
        url: `${origin}/pay/${id}`,
        metadata: nested(params.metadata) as Record<string, string>,
        created: seconds(),
        request: params,
      }
      store.sessions.set(id, session)
      return session
    },
  ],
  [
    "POST",
    /^\/v1\/checkout\/sessions\/(\w+)\/expire$/,
    (store, { id }) => {
      const session = get(store.sessions, "checkout session", id)
      if (session.status !== "open") {
        throw invalid("Only open Checkout Sessions can be expired")
      }
      session.status = "expired"
      session.url = null
      return session
    },
  ],
  [
    "POST",
    /^\/v1\/billing_portal\/configurations$/,
    (store, { params }) => {
      const id = newId("bpc")
      const configuration = { ...params, id }
      store.configurations.set(id, configuration)
      return configuration
    },
  ],
  [
    "POST",
    /^\/v1\/billing_portal\/configurations\/(\w+)$/,
    (store, { id, params }) => {
      const before = get(store.configurations, "configuration", id)
      const configuration = { ...before, ...params, id }
      store.configurations.set(id, configuration)
      return configuration
    },
  ],
  [
    "POST",
    /^\/v1\/billing_portal\/sessions$/,
    (store, { params, origin }) => {
      const customer = customerOf(store, params)
      const settings = text(params.configuration) ?? ""
      get(store.configurations, "configuration", settings)
      const id = newId("bps")
      store.portals.set(id, { id, customer, request: params })
      return {
        id,
        object: "billing_portal.session",
        customer,
        url: `${origin}/portal/${id}`,
      }
    },
  ],
  [
    "GET",
    /^\/v1\/events$/,
    (store, { params }) => {
      const types = list(params.types)
      if (types.length > 20) throw invalid("Too many event types")
      const created = nested(params.created)
      const from = Number(text(created.gte) ?? 0)
      const until = Number(text(created.lt) ?? Infinity)
      const found = store.events.filter(
        (event) =>
          (!types.length || types.includes(event.type)) &&
          event.created >= from &&
          event.created < until
      )
      return listed(found, params)
    },
  ],
]
