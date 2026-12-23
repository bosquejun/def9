import { defineContract, mutation, query } from "@def9/core"
import { z } from "zod"

import { sharedErrors } from "./errors.ts"
import { permissions } from "./permissions.ts"
import {
  Customer,
  CustomerDetail,
  customerId,
  CustomerInvoice,
  InvoiceStatus,
  InvoiceWithLinks,
  PlanName,
  SubscriptionStatus,
} from "./schemas.ts"

const providerErrors = ["BILLING_NOT_SET_UP", "PROVIDER_UNAVAILABLE"] as const

/** Every customer, for the people who run the app. */
export const customers = defineContract({
  permissions,
  errors: {
    BILLING_NOT_SET_UP: sharedErrors.BILLING_NOT_SET_UP,
    PROVIDER_UNAVAILABLE: sharedErrors.PROVIDER_UNAVAILABLE,
    CUSTOMER_NOT_FOUND: sharedErrors.CUSTOMER_NOT_FOUND,
    INVOICE_NOT_FOUND: sharedErrors.INVOICE_NOT_FOUND,
    NO_SUBSCRIPTION: sharedErrors.NO_SUBSCRIPTION,
  },
  operations: {
    getOverview: query({
      path: "/overview",
      auth: permissions.customers.read,
      label: "Get Overview",
      description:
        "How many subscriptions there are, what they bring in a month, and what needs attention.",
      input: z.object({}),
      output: z.object({
        canPay: z
          .boolean()
          .describe(
            "Whether the app takes payments, which needs a key for the provider."
          ),
        testMode: z.boolean(),
        revenue: z
          .array(z.object({ currency: z.string(), monthly: z.int() }))
          .describe(
            "What the active subscriptions bring in per month, by currency, in its smallest unit. A yearly price counts for a twelfth. Trials, discounts and tax are left out."
          ),
        subscriptions: z
          .record(SubscriptionStatus.exclude(["canceled"]), z.int())
          .describe("How many subscriptions there are, by status."),
        ending: z
          .int()
          .describe("How many subscriptions are canceled and still run."),
        plans: z
          .array(
            z.object({
              plan: PlanName.nullable().describe(
                "Null for a price that no plan has."
              ),
              subscriptions: z.int(),
            })
          )
          .describe("How many subscriptions each plan has."),
        failedEvents: z
          .int()
          .describe(
            "Events from the provider that could not be handled, up to 100."
          ),
      }),
    }),
    listCustomers: query({
      path: "/customers",
      auth: permissions.customers.read,
      paginate: true,
      label: "List Customers",
      description:
        "Everyone who opened the payment page, the newest first. Someone who never did isn't a customer yet.",
      input: z.object({
        status: SubscriptionStatus.optional(),
        unknownPrice: z
          .literal(true)
          .optional()
          .describe(
            "Only customers whose subscription has a price that no plan in the config has."
          ),
        search: z
          .string()
          .trim()
          .min(1)
          .max(255)
          .optional()
          .describe(
            "Part of a name or email address, or a whole ID of the customer here or at the provider."
          ),
      }),
      output: z.array(Customer),
    }),
    getCustomer: query({
      path: "/customers/{id}",
      auth: permissions.customers.read,
      label: "Get Customer",
      description: "One customer, with every subscription they had.",
      input: z.object({ id: customerId }),
      output: CustomerDetail,
      errors: ["CUSTOMER_NOT_FOUND"],
    }),
    refreshCustomer: mutation({
      path: "/customers/refresh/{id}",
      auth: permissions.customers.manage,
      label: "Refresh Customer",
      description:
        "Reads a customer's subscription and invoices from the provider.",
      input: z.object({ id: customerId }),
      output: CustomerDetail,
      errors: ["CUSTOMER_NOT_FOUND", ...providerErrors],
    }),
    cancelCustomer: mutation({
      path: "/customers/cancel/{id}",
      auth: permissions.customers.manage,
      label: "Cancel Customer",
      description:
        "Ends a customer's subscription, such as when their organization is removed. Does nothing for someone without one.",
      input: z.object({
        id: customerId,
        when: z
          .enum(["period_end", "now"])
          .describe(
            "period_end keeps the plan until the end of the period that is paid for. now ends it right away, without a refund."
          ),
      }),
      output: z.object({
        id: customerId,
        canceled: z
          .boolean()
          .describe("False when there was no subscription to cancel."),
      }),
      errors: [...providerErrors],
    }),
    resumeCustomer: mutation({
      path: "/customers/resume/{id}",
      auth: permissions.customers.manage,
      label: "Resume Customer",
      description: "Keeps a customer's subscription that was set to end.",
      input: z.object({ id: customerId }),
      output: CustomerDetail,
      errors: ["CUSTOMER_NOT_FOUND", "NO_SUBSCRIPTION", ...providerErrors],
    }),
    listCustomerInvoices: query({
      path: "/customer-invoices",
      auth: permissions.customers.read,
      paginate: true,
      label: "List Customer Invoices",
      description: "Every customer's invoices, the newest first.",
      input: z.object({
        status: InvoiceStatus.optional(),
        customerId: customerId.optional(),
      }),
      output: z.array(CustomerInvoice),
    }),
    getCustomerInvoice: query({
      path: "/customer-invoices/{id}",
      auth: permissions.customers.read,
      label: "Get Customer Invoice",
      description: "One customer's invoice, with fresh links to view it.",
      input: z.object({ id: z.string().min(1).max(255) }),
      output: InvoiceWithLinks,
      errors: ["INVOICE_NOT_FOUND", ...providerErrors],
    }),
  },
})
