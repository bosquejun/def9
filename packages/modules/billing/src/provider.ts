import { z } from "zod"

import {
  type CheckoutResult,
  InvoiceStatus,
  subscriptionStatuses,
} from "./contract/schemas.ts"

const timestamp = z.iso.datetime()

function callback<Callback>() {
  return z.custom<Callback>((value) => typeof value === "function")
}

/** A price in the config, as the provider describes it. */
export const providerPriceSchema = z.object({
  priceId: z.string(),
  productId: z.string(),
  active: z.boolean(),
  amount: z.int().nullable(),
  currency: z.string(),
  interval: z.string().nullable(),
  intervalCount: z.int(),
  /** Whether everyone pays the same fixed amount every time. */
  fixed: z.boolean(),
})
export type ProviderPrice = z.output<typeof providerPriceSchema>

/** A subscription, with the ID the provider gave it. */
export const providerSubscriptionSchema = z.object({
  id: z.string().min(1),
  status: z.enum(subscriptionStatuses),
  priceId: z.string().nullable(),
  productId: z.string().nullable(),
  interval: z.string().nullable(),
  intervalCount: z.int(),
  amount: z.int().nullable(),
  currency: z.string(),
  startedAt: timestamp,
  trialEndsAt: timestamp.nullable(),
  periodEndsAt: timestamp.nullable(),
  endsAt: timestamp.nullable(),
  endedAt: timestamp.nullable(),
})
export type ProviderSubscription = z.output<typeof providerSubscriptionSchema>

/** An invoice the customer was given, so never a draft. */
export const providerInvoiceSchema = z.object({
  id: z.string().min(1),
  number: z.string().nullable(),
  status: InvoiceStatus,
  total: z.int(),
  amountDue: z.int(),
  currency: z.string(),
  issuedAt: timestamp,
  dueAt: timestamp.nullable(),
  paidAt: timestamp.nullable(),
  nextAttemptAt: timestamp.nullable(),
  attempts: z.int(),
})
export type ProviderInvoice = z.output<typeof providerInvoiceSchema>

/** Everything the provider has about one payer now. */
export type ProviderCustomer = {
  name: string | null
  email: string | null
  subscriptions: ProviderSubscription[]
  invoices: (ProviderInvoice & { amountPaid: number })[]
}

/** Something that happened, without what it says about anyone. */
export type ProviderEvent = {
  id: string
  /** The provider's name for it. */
  type: string
  live: boolean
  /** Whose event it is. Null for one about prices, which belongs to nobody. */
  customerId: string | null
  occurredAt: string
}

/** The organization or person who pays, by the app's own ID. */
export type ProviderPayer = { id: string; type: "user" | "organization" }

/**
 * The provider's customer who stands for a payer. A provider with one customer
 * per email address may have the same one for several payers.
 */
type CustomerOf = { customerId: string; payer: ProviderPayer }

/** A product people can switch to, with the prices that can be bought. */
export type ProviderOffer = { product: string; prices: string[] }

/** What a provider does for billing. Each one is asked for present facts. */
export type ProviderClient = {
  /** Whether the provider accepts the key at the moment. */
  checkKey(): Promise<"working" | "refused" | "unreachable">

  /** The prices the config names, by reference. Null for one it doesn't have. */
  readPrices(
    references: readonly string[]
  ): Promise<Record<string, ProviderPrice | null>>

  /** Makes a customer, or finds the one it has, and returns its ID. */
  createCustomer(request: {
    payer: ProviderPayer
    name: string | null
    email: string | null
    /** The same for two requests at once, which have to get one customer. */
    attempt: number | null
  }): Promise<string>

  /** What belongs to this payer, when others share the customer. */
  readCustomer(customer: CustomerOf): Promise<
    | ProviderCustomer
    /** Someone deleted the customer, which ends every subscription. */
    | "deleted"
    /** There never was such a customer in this account. */
    | "unknown"
  >
  readSubscription(id: string): Promise<ProviderSubscription | null>
  readInvoiceLinks(
    id: string
  ): Promise<{ url: string | null; pdf: string | null } | null>

  /**
   * Opens a page to pay for a first plan, and closes any other the payer has
   * open. Asking twice for the same gives the same page.
   */
  readCheckout?(
    id: string,
    customerId: string,
    payerId: string
  ): Promise<z.output<typeof CheckoutResult>>
  openCheckout(
    request: CustomerOf & {
      plan: string
      priceId: string
      trialDays: number | null
      promotionCodes: boolean
      builtInReturn?: boolean
      successUrl: string
      cancelUrl: string
    }
  ): Promise<{ url: string }>

  /** Opens a page for payment details. Null for a customer it doesn't have. */
  openPortal(
    request: CustomerOf & {
      page: "home" | "payment_method"
      offers: ProviderOffer[]
      returnUrl: string
    }
  ): Promise<{ url: string } | null>

  /**
   * Switches a subscription to another price. The address is a page that shows
   * what it costs and asks to confirm, or null when the switch is done. Null
   * instead of an answer means there is no such subscription.
   */
  changePlan(
    request: CustomerOf & {
      subscriptionId: string
      priceId: string
      offers: ProviderOffer[]
      /** Where to go without a switch, and after one. */
      returnUrl: string
      doneUrl: string
    }
  ): Promise<{ url: string | null } | null>

  /**
   * Ends each of the payer's subscriptions with the period that is paid for,
   * or now. One that isn't paid for always ends now, so nobody is charged for
   * it after they left. `now` closes open payment pages too. False when there
   * is nothing to end.
   */
  cancel(request: CustomerOf & { when: "period_end" | "now" }): Promise<boolean>

  /** Keeps a subscription that was set to end. False when it ended. */
  resume(subscriptionId: string): Promise<boolean>

  /** The event in a signed request. Null for one billing has no use for. */
  readEvent(request: {
    body: string
    headers: Record<string, string | undefined>
  }): Promise<ProviderEvent | null>

  /** What happened between two times, in case the webhook missed it. */
  listEvents(range: { from: Date; until: Date }): AsyncIterable<ProviderEvent>
}

/** Keeps a fact between requests, for this provider and mode only. */
type Memory = {
  read<Schema extends z.ZodType>(
    name: string,
    schema: Schema
  ): Promise<z.output<Schema> | null>
  write(name: string, value: Record<string, unknown>): Promise<void>
}

/**
 * Who takes the payments. The value is light, since the config carries it.
 * `connect` loads the rest the first time billing needs it.
 */
export const paymentProviderSchema = z
  .strictObject({
    id: z
      .string()
      .regex(/^[a-z][a-z0-9-]*$/, "Expected an ID in lowercase, such as stripe")
      .max(30),
    name: z.string().min(1).describe("What people see, such as Stripe."),
    ready: z.boolean().describe("Whether it has a key, so people can pay."),
    /**
     * Which customers count. Without a key it's the live ones, so nobody who
     * pays loses their plan while the key is missing.
     */
    live: z.boolean(),
    hearsEvents: z
      .boolean()
      .describe("Whether it can check who signed an event."),
    variables: z
      .strictObject({ key: z.string(), webhookSecret: z.string() })
      .describe("The environment variables to name when one is missing."),
    maxPaidPlans: z.int().positive().optional(),
    isCustomerId: callback<(text: string) => boolean>(),
    customerUrl: callback<(customerId: string) => string | null>().describe(
      "The customer's page in the provider's dashboard."
    ),
    connect:
      callback<(context: { memory: Memory }) => Promise<ProviderClient>>(),
  })
  .describe("Takes the payments and keeps the prices.")
export type PaymentProvider = z.output<typeof paymentProviderSchema>

/** Why a provider couldn't do what billing asked. */
export class ProviderError extends Error {
  override name = "ProviderError"
  readonly reason: "unavailable" | "not_signed" | "not_readable"
  /** What an operator needs to know about it, without anyone's data. */
  readonly facts: Record<string, unknown>

  /** People only see the message of an event that is `not_readable`. */
  constructor(
    reason: ProviderError["reason"],
    message: string,
    {
      facts = {},
      cause,
    }: { facts?: Record<string, unknown>; cause?: unknown } = {}
  ) {
    super(message, { cause })
    this.reason = reason
    this.facts = facts
  }
}

/** Whether a subscription still counts, so nobody can start a second one. */
export const isOpen = (subscription: { status: string }) =>
  subscription.status !== "canceled"

/** Whether the current period is paid for, or free as a trial. */
export const isPaidUp = (subscription: { status: string }) =>
  subscription.status === "active" || subscription.status === "trialing"
