import { defineModel, fk } from "@def9/core/server"
import { z } from "zod"

import { subscriptionStatuses } from "../contract/schemas.ts"
import billing from "../index.ts"

const timestamp = z.iso.datetime()
const entity = {
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
}

/**
 * Who pays. Stripe keeps test and live customers apart, so someone has a row
 * for each, and switching keys never overwrites a live one.
 */
export const customersModel = defineModel(billing, {
  name: "customers",
  primaryKey: { column: "id", prefix: "bcu" },
  schema: z.object({
    ...entity,
    // The organization's or the person's own ID.
    ownerId: z.string(),
    type: z.enum(["user", "organization"]),
    live: z.boolean(),
    stripeCustomerId: z.string().nullable(),
    name: z.string().nullable(),
    // In lowercase, so it can be found.
    email: z.string().nullable(),
    // The subscription that decides the plan, or else the latest one that ended.
    subscriptionId: z.string().nullable(),
    status: z.enum(subscriptionStatuses).nullable(),
    // What that subscription is for, to find the ones no plan covers.
    productId: z.string().nullable(),
    // Goes up with every sync, so a slower one can't store older facts.
    version: z.int(),
    syncedAt: timestamp.nullable(),
  }),
  unique: [["ownerId", "live"], "stripeCustomerId"],
  indexes: ["status", "productId", "email", "createdAt"],
  search: ["name", "email"],
})

/** Copies of Stripe's subscriptions. The ID is Stripe's. */
export const subscriptionsModel = defineModel(billing, {
  name: "subscriptions",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    live: z.boolean(),
    customerId: z.string(),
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
  }),
  foreignKeys: { customerId: fk(customersModel, { onDelete: "cascade" }) },
  indexes: ["customerId", "status"],
})

/** Copies of Stripe's invoices, without the links, which expire. */
export const invoicesModel = defineModel(billing, {
  name: "invoices",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    live: z.boolean(),
    customerId: z.string(),
    number: z.string().nullable(),
    status: z.enum(["open", "paid", "void", "uncollectible"]),
    total: z.int(),
    amountDue: z.int(),
    currency: z.string(),
    issuedAt: timestamp,
    dueAt: timestamp.nullable(),
    paidAt: timestamp.nullable(),
    nextAttemptAt: timestamp.nullable(),
    attempts: z.int(),
  }),
  foreignKeys: { customerId: fk(customersModel, { onDelete: "cascade" }) },
  indexes: ["customerId", "status", "issuedAt"],
})

/** Which Stripe events arrived and whether they were handled, without their contents. */
export const eventsModel = defineModel(billing, {
  name: "events",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    live: z.boolean(),
    type: z.string(),
    // Null for an event about prices, which belongs to nobody.
    stripeCustomerId: z.string().nullable(),
    status: z.enum(["pending", "done", "failed"]),
    source: z.enum(["webhook", "catch_up"]),
    problem: z.string().nullable(),
    occurredAt: timestamp,
  }),
  indexes: ["status", "source", "stripeCustomerId", "createdAt"],
})

/** Single facts the module keeps, by name, such as the prices it last read. */
export const stateModel = defineModel(billing, {
  name: "state",
  primaryKey: { column: "id" },
  schema: z.object({ ...entity, value: z.record(z.string(), z.unknown()) }),
})
