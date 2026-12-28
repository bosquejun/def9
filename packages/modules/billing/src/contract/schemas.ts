import { z } from "zod"

import { intervals } from "../plans.ts"

const timestamp = z.iso.datetime()

/** Who takes the payments, to name to people. */
export const Provider = z
  .object({
    id: z.string().describe("Such as stripe."),
    name: z.string().describe("What people see, such as Stripe."),
  })
  .describe("Who takes the payments.")

export const Interval = z
  .enum(intervals)
  .describe("How often the subscription is paid.")

/** An amount in the smallest unit. `formatMoney()` in the client entry shows it. */
const amount = z
  .int()
  .describe(
    "In the currency's smallest unit, so 1900 is 19.00 USD and 1900 JPY."
  )
const currency = z.string().describe("Three-letter ISO 4217 code, such as USD.")

export const planId = z
  .string()
  .min(1)
  .max(50)
  .describe("A plan's ID from the config, such as pro.")

export const customerId = z
  .string()
  .min(1)
  .max(64)
  .describe("The ID of the organization or person who pays.")

const CustomerType = z
  .enum(["user", "organization"])
  .describe(
    "Who pays: an organization when the app has organizations, else a person."
  )

const Limits = z
  .record(z.string(), z.int().nullable())
  .describe(
    "How much the plan includes, by the names in the config. Null means no limit."
  )

export const PlanPrice = z.object({ interval: Interval, amount, currency })

/** A plan as anyone sees it, such as on a pricing page. */
export const Plan = z.object({
  id: planId,
  name: z.string(),
  description: z.string().nullable(),
  features: z.array(z.string()),
  limits: Limits,
  prices: z
    .array(PlanPrice)
    .describe(
      "What the plan costs. Empty for the free plan, and for one that can't be bought at the moment."
    ),
  free: z.boolean().describe("Whether this is the plan nobody pays for."),
  trialDays: z
    .int()
    .nullable()
    .describe("Free days before the first payment, once per customer."),
})

/** The plan a customer is on. */
export const PlanName = z.object({ id: planId, name: z.string() })

export const subscriptionStatuses = [
  "trialing",
  "active",
  "past_due",
  "unpaid",
  "paused",
  "incomplete",
  "canceled",
] as const

export const SubscriptionStatus = z
  .enum(subscriptionStatuses)
  .describe(
    "As the provider reports it. The plan applies while it is trialing, active or past_due."
  )

export const Subscription = z.object({
  plan: PlanName.nullable().describe(
    "The plan it pays for, even while it isn't paid. Null for a price that no plan has."
  ),
  status: SubscriptionStatus,
  interval: Interval.nullable().describe(
    "Null for a period that no plan offers, such as a week."
  ),
  amount: amount
    .nullable()
    .describe("What one period costs before discounts and tax."),
  currency,
  trialEndsAt: timestamp.nullable(),
  periodEndsAt: timestamp
    .nullable()
    .describe(
      "When the period that is paid for ends, and the next one starts."
    ),
  endsAt: timestamp
    .nullable()
    .describe("When the subscription ends, once it has been canceled."),
  cancelsAtOnce: z
    .boolean()
    .describe(
      "Whether canceling ends the subscription right away, because the current period isn't paid for. Otherwise it ends with the period."
    ),
})

/** A payment that failed and is still due. */
const PaymentDue = z.object({
  invoiceId: z.string(),
  amountDue: amount,
  currency,
  nextAttemptAt: timestamp
    .nullable()
    .describe("When the provider tries again by itself, if it will."),
})

/** What the caller's organization, or the caller, is subscribed to. */
export const CheckoutResult = z.enum([
  "paid",
  "failed",
  "trial",
  "pending",
  "completed",
  "unverified",
])
export const Account = z.object({
  organizationName: z.string().optional(),
  checkoutResult: CheckoutResult.optional().describe(
    "Outcome for the requested checkout session, verified for the current customer."
  ),
  customer: z.object({ id: customerId, type: CustomerType }),
  plan: Plan.nullable().describe(
    "The plan that applies now. Null when nothing is paid for and the app has no free plan."
  ),
  limits: Limits.describe(
    "The limits that apply now. Null means no limit, and without a plan every limit is 0."
  ),
  subscription: Subscription.nullable().describe(
    "The current subscription. Null on the free plan, and after a subscription ended."
  ),
  ended: z
    .object({
      plan: PlanName.nullable().describe("Null for a price that no plan has."),
      endedAt: timestamp,
    })
    .nullable()
    .describe(
      "The last subscription, once it ended. Null while there is one, and for someone who never subscribed."
    ),
  payment: PaymentDue.nullable().describe(
    "The payment that failed and is still due. Null for someone who can't manage billing."
  ),
  trialAvailable: z
    .boolean()
    .describe(
      "Whether a plan's trialDays apply. They don't after a first subscription."
    ),
  canManage: z
    .boolean()
    .describe(
      "Whether the caller may change the plan and see invoices. In an organization, that takes the billing:subscription.manage permission."
    ),
  canPay: z
    .boolean()
    .describe(
      "Whether the app takes payments, which needs a key for the provider."
    ),
  testMode: z
    .boolean()
    .describe("Whether payments are only tests, made with a test key."),
  provider: Provider,
})

export const InvoiceStatus = z.enum(["open", "paid", "void", "uncollectible"])

export const Invoice = z.object({
  id: z.string(),
  number: z.string().nullable(),
  status: InvoiceStatus,
  total: amount,
  amountDue: amount.describe("What is still to be paid."),
  currency,
  issuedAt: timestamp,
  dueAt: timestamp.nullable(),
  paidAt: timestamp.nullable(),
  nextAttemptAt: timestamp
    .nullable()
    .describe("When the provider tries a failed payment again, if it will."),
  attempts: z.int().describe("How often a payment was tried."),
})

/** An invoice with the provider's links to it. They expire, so ask when someone clicks. */
export const InvoiceWithLinks = Invoice.extend({
  url: z
    .url()
    .nullable()
    .describe("The provider's page to view or pay the invoice."),
  pdf: z.url().nullable().describe("The invoice as a PDF."),
})

/** A page of the provider to send the person to. */
export const ProviderPage = z.object({
  url: z.url().describe("Send the person here. It works for a short time."),
})

export const PlanChange = z.object({
  url: z
    .url()
    .nullable()
    .describe(
      "Send the person here to confirm the switch. Null when it is done already."
    ),
})

export const returnTo = z
  .string()
  .min(1)
  .max(2000)
  .optional()
  .describe(
    "Where the person comes back to: a path of your app, such as /settings/billing, or a full address. With a root app URL, defaults to /billing/return unless returnPages is false."
  )

/** A customer in the operator's list. */
export const Customer = z.object({
  id: customerId,
  type: CustomerType,
  name: z.string().nullable(),
  email: z.string().nullable(),
  plan: PlanName.nullable().describe(
    "The plan that applies now. Null without one."
  ),
  subscription: Subscription.nullable().describe(
    "The latest subscription, which may have ended. Null for a customer who never had one."
  ),
  unknownPrice: z
    .boolean()
    .describe("Whether they pay a price that no plan in the config has."),
  createdAt: timestamp,
})

export const CustomerDetail = Customer.extend({
  limits: Limits,
  payment: PaymentDue.nullable().describe(
    "The payment that failed and is still due."
  ),
  subscriptions: z
    .array(
      Subscription.extend({
        id: z.string(),
        startedAt: timestamp,
        endedAt: timestamp.nullable(),
      })
    )
    .describe("Every subscription, the latest first."),
  provider: Provider,
  providerCustomerId: z
    .string()
    .nullable()
    .describe(
      "The provider's ID for the customer. Null for one it no longer has."
    ),
  providerUrl: z
    .url()
    .nullable()
    .describe("The customer's page in the provider's dashboard."),
  syncedAt: timestamp
    .nullable()
    .describe("When this was last read from the provider."),
  testMode: z.boolean(),
})

/** An invoice with who it's for, as operators see it. */
export const CustomerInvoice = Invoice.extend({
  customer: z.object({
    id: customerId,
    name: z.string().nullable(),
    email: z.string().nullable(),
  }),
})
