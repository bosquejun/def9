import { defineContract, error, event, gap, mutation, query } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import {
  Account,
  customerId,
  Interval,
  Invoice,
  InvoiceWithLinks,
  Plan,
  PlanChange,
  planId,
  ProviderPage,
  returnTo,
} from "./schemas.ts"

const hourly = (max: number) => ({ max, window: "1h", by: "caller" }) as const

/** What every operation that sends someone to the provider can answer. */
const pageErrors = [
  "BILLING_NOT_SET_UP",
  "PROVIDER_UNAVAILABLE",
  "MANAGE_REQUIRED",
  "SIGN_IN_REQUIRED",
  "RETURN_NOT_ALLOWED",
] as const

const changeErrors = [
  "BILLING_NOT_SET_UP",
  "PROVIDER_UNAVAILABLE",
  "MANAGE_REQUIRED",
  "SIGN_IN_REQUIRED",
  "NO_SUBSCRIPTION",
] as const

const customer = {
  customerId,
  customerType: z.enum(["user", "organization"]),
}
const plan = {
  planId: planId.nullable().describe("Null for a price no plan has."),
  interval: Interval.nullable(),
}
const money = { amount: z.int(), currency: z.string() }

/** The caller's own subscription, and what they can subscribe to. */
export const account = defineContract({
  permissions,
  errors: {
    BILLING_NOT_SET_UP: sharedErrors.BILLING_NOT_SET_UP,
    PROVIDER_UNAVAILABLE: sharedErrors.PROVIDER_UNAVAILABLE,
    MANAGE_REQUIRED: sharedErrors.MANAGE_REQUIRED,
    SIGN_IN_REQUIRED: sharedErrors.SIGN_IN_REQUIRED,
    NO_SUBSCRIPTION: sharedErrors.NO_SUBSCRIPTION,
    INVOICE_NOT_FOUND: sharedErrors.INVOICE_NOT_FOUND,
    PLAN_NOT_AVAILABLE: error({
      kind: "unprocessable_entity",
      message: "This plan can't be bought for that period.",
    }),
    ALREADY_SUBSCRIBED: error({
      kind: "conflict",
      message: "There is a subscription already. Change its plan instead.",
    }),
    ALREADY_ON_PLAN: error({
      kind: "conflict",
      message: "The subscription has this plan already.",
    }),
    CHANGE_NOT_POSSIBLE: error({
      kind: "conflict",
      message:
        "The plan can't change now. Pay what is due first, or keep the subscription if it is set to end.",
    }),
    RETURN_NOT_ALLOWED: error({
      kind: "bad_request",
      message:
        "People can't be sent back to this address, because the billing module's config doesn't list it.",
    }),
  },
  gaps: {
    resolveCustomer: gap({
      input: z.object({
        id: customerId,
        type: z.enum(["user", "organization"]),
        user: z
          .object({
            id: z.string(),
            name: z.string().nullable(),
            email: z.string().nullable(),
          })
          .describe("Who is subscribing."),
      }),
      output: z.object({
        name: z.string().trim().min(1).max(250).nullable(),
        email: z.email().nullable(),
      }),
      description:
        "The name and email address a new customer has at the payment provider, where receipts and invoices use them. Defaults to the person who subscribes, without a name for an organization.",
    }),
  },
  events: {
    subscriptionStarted: event({
      payload: z.object({
        ...customer,
        ...plan,
        trialEndsAt: z.iso.datetime().nullable(),
      }),
      description: "A customer subscribed to a plan, or started its trial.",
    }),
    subscriptionChanged: event({
      payload: z.object({
        ...customer,
        ...plan,
        status: z.string(),
        endsAt: z.iso.datetime().nullable(),
        previous: z.object({
          ...plan,
          status: z.string(),
          endsAt: z.iso.datetime().nullable(),
        }),
      }),
      description:
        "A subscription has another plan, period or status, or was set to end or to go on.",
    }),
    subscriptionEnded: event({
      payload: z.object({ ...customer, ...plan }),
      description: "A subscription ended, so its plan no longer applies.",
    }),
    invoicePaid: event({
      payload: z.object({ ...customer, invoiceId: z.string(), ...money }),
      description: "A customer paid an invoice.",
    }),
    paymentFailed: event({
      payload: z.object({
        ...customer,
        invoiceId: z.string(),
        ...money,
        attempt: z.int().describe("How often this payment was tried."),
        nextAttemptAt: z.iso
          .datetime()
          .nullable()
          .describe("When the provider tries again, if it will."),
      }),
      description: "A payment for a subscription failed.",
    }),
  },
  operations: {
    listPlans: query({
      path: "/plans",
      auth: "public",
      label: "List Plans",
      description: "The plans people can subscribe to, with their prices.",
      input: z.object({}),
      output: z.array(Plan),
    }),
    getAccount: query({
      path: "/account",
      tenant: "required",
      label: "Get Account",
      description:
        "The plan, limits and subscription of the current organization, or of the caller in an app without organizations.",
      input: z.object({}),
      output: Account,
      errors: ["SIGN_IN_REQUIRED"],
    }),
    refreshAccount: mutation({
      path: "/account/refresh",
      tenant: "required",
      label: "Refresh Account",
      description:
        "Reads the subscription from the payment provider again. Call it when someone comes back from one of its pages, so they see the change at once.",
      input: z.object({
        checkoutId: z
          .string()
          .regex(/^[A-Za-z0-9_-]{1,255}$/)
          .optional(),
      }),
      output: Account,
      errors: ["PROVIDER_UNAVAILABLE", "MANAGE_REQUIRED", "SIGN_IN_REQUIRED"],
      rateLimit: hourly(60),
    }),
    startCheckout: mutation({
      path: "/checkout",
      tenant: "required",
      idempotent: true,
      label: "Start Checkout",
      description:
        "Opens a payment page to subscribe to a plan. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({
        plan: planId,
        interval: Interval,
        returnTo,
      }),
      output: ProviderPage,
      errors: [...pageErrors, "PLAN_NOT_AVAILABLE", "ALREADY_SUBSCRIBED"],
      rateLimit: hourly(60),
    }),
    changePlan: mutation({
      path: "/subscription/change",
      tenant: "required",
      label: "Change Plan",
      description:
        "Switches to another plan. The answer has the address of a page that shows what it costs and asks to confirm it, or null when the switch is done. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({
        plan: planId,
        interval: Interval,
        returnTo,
      }),
      output: PlanChange,
      errors: [
        ...pageErrors,
        "PLAN_NOT_AVAILABLE",
        "NO_SUBSCRIPTION",
        "ALREADY_ON_PLAN",
        "CHANGE_NOT_POSSIBLE",
      ],
      rateLimit: hourly(60),
    }),
    cancelSubscription: mutation({
      path: "/subscription/cancel",
      tenant: "required",
      label: "Cancel Subscription",
      description:
        "Ends the subscription when the period that is paid for ends, or right away when it isn't paid for. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({}),
      output: Account,
      errors: changeErrors,
      rateLimit: hourly(30),
    }),
    resumeSubscription: mutation({
      path: "/subscription/resume",
      tenant: "required",
      label: "Resume Subscription",
      description:
        "Keeps a subscription that was set to end. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({}),
      output: Account,
      errors: changeErrors,
      rateLimit: hourly(30),
    }),
    openPortal: mutation({
      path: "/portal",
      tenant: "required",
      label: "Open Portal",
      description:
        "Opens the provider's page to change the payment method or billing details. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({
        page: z
          .enum(["home", "payment_method"])
          .default("home")
          .describe("Which page to open. Defaults to home."),
        returnTo,
      }),
      output: ProviderPage,
      errors: [...pageErrors, "NO_SUBSCRIPTION"],
      rateLimit: hourly(60),
    }),
    listInvoices: query({
      path: "/invoices",
      tenant: "required",
      paginate: true,
      label: "List Invoices",
      description:
        "Invoices, the newest first. In an organization it takes the billing:subscription.manage permission.",
      output: z.array(Invoice),
      errors: ["MANAGE_REQUIRED", "SIGN_IN_REQUIRED"],
    }),
    getInvoice: query({
      path: "/invoices/{id}",
      tenant: "required",
      label: "Get Invoice",
      description:
        "One invoice, with fresh links to view, pay or download it. In an organization it takes the billing:subscription.manage permission.",
      input: z.object({ id: z.string().min(1).max(255) }),
      output: InvoiceWithLinks,
      errors: [
        "INVOICE_NOT_FOUND",
        "BILLING_NOT_SET_UP",
        "PROVIDER_UNAVAILABLE",
        "MANAGE_REQUIRED",
        "SIGN_IN_REQUIRED",
      ],
      rateLimit: hourly(120),
    }),
  },
})
