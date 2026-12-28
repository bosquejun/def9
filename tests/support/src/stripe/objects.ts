import { randomBytes } from "node:crypto"

/** Form fields as Stripe reads them: `items[0][price]=x` becomes nested objects. */
export type Params = { [name: string]: string | Params | undefined }

export function parseParams(text: string): Params {
  const root: Params = {}
  for (const [key, value] of new URLSearchParams(text)) {
    const path = key.replaceAll("]", "").split("[")
    const last = path.pop() ?? ""
    let node = root
    for (const name of path) {
      const next = node[name]
      node = typeof next === "object" ? next : ((node[name] = {}) as Params)
    }
    node[last] = value
  }
  return root
}

export const text = (value: string | Params | undefined) =>
  typeof value === "string" ? value : undefined

/** The members of a list, which arrives with numbered names. */
export const list = (value: string | Params | undefined) =>
  typeof value === "object" ? Object.values(value) : []

/** A nested object, or an empty one. */
export const nested = (value: string | Params | undefined): Params =>
  typeof value === "object" ? value : {}

export const newId = (prefix: string) =>
  `${prefix}_${randomBytes(9).toString("hex")}`

export const seconds = (time = Date.now()) => Math.floor(time / 1000)

export type PriceSettings = {
  id?: string
  product?: string
  lookup_key?: string | null
  unit_amount?: number | null
  currency?: string
  interval?: string
  interval_count?: number
  usage_type?: string
  billing_scheme?: string
  active?: boolean
}

export function newPrice(settings: PriceSettings) {
  return {
    id: settings.id ?? newId("price"),
    object: "price",
    product: settings.product ?? newId("prod"),
    lookup_key: settings.lookup_key ?? null,
    unit_amount: settings.unit_amount ?? null,
    currency: settings.currency ?? "usd",
    active: settings.active ?? true,
    billing_scheme: settings.billing_scheme ?? "per_unit",
    recurring: {
      interval: settings.interval ?? "month",
      interval_count: settings.interval_count ?? 1,
      usage_type: settings.usage_type ?? "licensed",
    },
  }
}
export type FakePrice = ReturnType<typeof newPrice>

export function newCustomer(params: Params) {
  return {
    id: newId("cus"),
    object: "customer",
    name: text(params.name) ?? null,
    email: text(params.email) ?? null,
    metadata: nested(params.metadata) as Record<string, string>,
    created: seconds(),
    deleted: undefined as true | undefined,
  }
}
export type FakeCustomer = ReturnType<typeof newCustomer>

const lengths: Record<string, number> = {
  day: 1,
  week: 7,
  month: 30,
  year: 365,
}

/** When a period that starts now ends. */
export function periodEnd(start: number, price: FakePrice) {
  const { interval, interval_count } = price.recurring
  return start + (lengths[interval] ?? 30) * interval_count * 86_400
}

export function newSubscription(options: {
  customer: string
  price: FakePrice
  quantity?: number
  trialDays?: number
  metadata?: Record<string, string>
}) {
  const { customer, price, quantity = 1, trialDays, metadata = {} } = options
  const start = seconds()
  const trialEnd = trialDays ? start + trialDays * 86_400 : null
  return {
    id: newId("sub"),
    object: "subscription",
    customer,
    status: trialDays ? "trialing" : "active",
    currency: price.currency,
    metadata,
    created: start,
    start_date: start,
    trial_end: trialEnd,
    cancel_at: null as number | null,
    cancel_at_period_end: false,
    canceled_at: null as number | null,
    ended_at: null as number | null,
    items: {
      object: "list",
      data: [
        {
          id: newId("si"),
          object: "subscription_item",
          price,
          quantity,
          current_period_start: start,
          current_period_end: trialEnd ?? periodEnd(start, price),
        },
      ],
    },
  }
}
export type FakeSubscription = ReturnType<typeof newSubscription>

export function newInvoice(
  subscription: FakeSubscription,
  origin: string,
  options: { number: number; total?: number; status?: string }
) {
  const [item] = subscription.items.data
  const total =
    options.total ??
    (subscription.status === "trialing"
      ? 0
      : (item.price.unit_amount ?? 0) * item.quantity)
  const status = options.status ?? "paid"
  const now = seconds()
  const paid = status === "paid"
  const id = newId("in")
  return {
    id,
    object: "invoice",
    customer: subscription.customer,
    number: `FAKE-${String(options.number).padStart(4, "0")}`,
    status,
    currency: subscription.currency,
    total,
    amount_due: total,
    amount_paid: paid ? total : 0,
    amount_remaining: paid ? 0 : total,
    attempt_count: status === "draft" ? 0 : 1,
    next_payment_attempt: null as number | null,
    due_date: null as number | null,
    created: now,
    hosted_invoice_url: `${origin}/invoice/${id}`,
    invoice_pdf: `${origin}/invoice/${id}/pdf`,
    parent: {
      type: "subscription_details",
      subscription_details: { subscription: subscription.id },
    },
    status_transitions: {
      finalized_at: status === "draft" ? null : now,
      paid_at: paid ? now : null,
      voided_at: null,
      marked_uncollectible_at: null,
    },
  }
}
export type FakeInvoice = ReturnType<typeof newInvoice>

export type FakeSession = {
  subscription?: string
  id: string
  object: string
  customer: string
  status: "open" | "complete" | "expired"
  url: string | null
  metadata: Record<string, string>
  created: number
  /** What the app asked for, which the payment page acts on. */
  request: Params
}

export type FakeEvent = {
  id: string
  object: "event"
  type: string
  created: number
  livemode: boolean
  api_version: string
  data: { object: object }
}
