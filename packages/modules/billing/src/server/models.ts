import { defineModel, fk } from "@def9/core/server"
import { z } from "zod"

import { subscriptionStatuses } from "../contract/schemas.ts"
import billing from "../index.ts"
import {
  providerInvoiceSchema,
  providerSubscriptionSchema,
} from "../provider.ts"

const timestamp = z.iso.datetime()
const entity = {
  id: z.string().min(1),
  createdAt: timestamp,
  updatedAt: timestamp,
}
/** Whose row it is: the provider's ID, and whether real money moves. */
const owner = { provider: z.string(), live: z.boolean() }

/**
 * Who pays. Providers keep test and live customers apart, so someone has a row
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
    ...owner,
    // The provider's ID. Payers share one if it has one per email address.
    providerCustomerId: z.string().nullable(),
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
  unique: [["ownerId", "provider", "live"]],
  indexes: ["providerCustomerId", "status", "productId", "email", "createdAt"],
  search: ["name", "email"],
})

/** Copies of the provider's subscriptions, with its IDs. */
export const subscriptionsModel = defineModel(billing, {
  name: "subscriptions",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    ...owner,
    customerId: z.string(),
    ...providerSubscriptionSchema.shape,
  }),
  foreignKeys: { customerId: fk(customersModel, { onDelete: "cascade" }) },
  indexes: ["customerId", "status"],
})

/** Copies of the provider's invoices, without the links, which expire. */
export const invoicesModel = defineModel(billing, {
  name: "invoices",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    ...owner,
    customerId: z.string(),
    ...providerInvoiceSchema.shape,
  }),
  foreignKeys: { customerId: fk(customersModel, { onDelete: "cascade" }) },
  indexes: ["customerId", "status", "issuedAt"],
})

/** Which events arrived and whether they were handled, without their contents. */
export const eventsModel = defineModel(billing, {
  name: "events",
  primaryKey: { column: "id" },
  schema: z.object({
    ...entity,
    ...owner,
    type: z.string(),
    // Null for an event about prices, which belongs to nobody.
    providerCustomerId: z.string().nullable(),
    status: z.enum(["pending", "done", "failed"]),
    source: z.enum(["webhook", "catch_up"]),
    problem: z.string().nullable(),
    occurredAt: timestamp,
  }),
  indexes: ["status", "source", "providerCustomerId", "createdAt"],
})

/** Single facts the module keeps, by name, such as the prices it last read. */
export const stateModel = defineModel(billing, {
  name: "state",
  primaryKey: { column: "id" },
  schema: z.object({ ...entity, value: z.record(z.string(), z.unknown()) }),
})
