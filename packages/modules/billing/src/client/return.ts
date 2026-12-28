import { z } from "zod"
import type { Account } from "../contract/schemas.ts"

export type Snapshot = z.output<typeof Account>
export const intentStorageName = "def9.billing.return"
export const intentSchema = z.strictObject({
  customer: z.string().min(1),
  organization: z.boolean(),
  action: z.enum(["subscribed", "changed", "updated"]),
  plan: z.string().optional(),
  interval: z.enum(["month", "year"]).optional(),
  previous: z.string().nullable(),
  previousInterval: z.enum(["month", "year"]).nullable(),
  started: z.number(),
})
export type Intent = z.output<typeof intentSchema>

/** Call before opening a hosted page in the same tab. No credentials are stored. */
export function billingReturnUrl(
  account: Snapshot,
  target:
    | {
        action: "subscribed" | "changed"
        plan: string
        interval: "month" | "year"
      }
    | { action: "updated" }
) {
  const intent = intentSchema.parse({
    ...target,
    customer: account.customer.id,
    organization: account.customer.type === "organization",
    previous: account.subscription?.plan?.id ?? null,
    previousInterval: account.subscription?.interval ?? null,
    started: Date.now(),
  })
  try {
    sessionStorage.setItem(intentStorageName, JSON.stringify(intent))
  } catch {
    // Built-in checkout also carries the server-selected tenant in the URL.
  }
  return new URL("/billing/return", location.origin).href
}

export function readIntent(raw: string | null, now = Date.now()) {
  if (!raw) return
  try {
    const intent = intentSchema.parse(JSON.parse(raw))
    if (intent.started <= now && now - intent.started < 30 * 60 * 1000)
      return intent
  } catch {
    return
  }
}

const hintSchema = z.enum(["subscribed", "changed", "updated", "canceled"])
const tenantId = /^[a-zA-Z0-9_-]{1,64}$/
export function returnTenant(search: string, intent?: Intent) {
  const ids = new URLSearchParams(search).getAll("organization")
  if (!ids.length) return intent?.organization ? intent.customer : undefined
  return ids.length === 1 && tenantId.test(ids[0]) ? ids[0] : null
}
export function workspaceLink(
  account: Snapshot | undefined,
  template?: string
) {
  if (
    !account?.canManage ||
    account.customer.type !== "organization" ||
    !tenantId.test(account.customer.id) ||
    !account.checkoutResult ||
    account.checkoutResult === "unverified"
  )
    return
  return {
    name: account.organizationName,
    href: template?.replace(":organizationId", account.customer.id),
  }
}

export function outcome(search: string) {
  const values = new URLSearchParams(search).getAll("billing")
  return values.length === 1 ? hintSchema.safeParse(values[0]).data : undefined
}

export function resultOf(
  account: Snapshot,
  hint: ReturnType<typeof outcome>,
  intent?: Intent
) {
  const { payment, subscription: sub, customer } = account
  if (hint === "subscribed" && account.checkoutResult) {
    switch (account.checkoutResult) {
      case "unverified":
        return "neutral"
      case "completed":
        return "complete"
      case "trial":
        return sub?.status === "trialing" ? "trial" : "pending"
      default:
        return account.checkoutResult
    }
  }
  if (hint === "canceled" && !sub) return "canceled"
  if (payment && hint === "updated") return "due"
  if (
    !intent ||
    customer.id !== intent.customer ||
    (customer.type === "organization") !== intent.organization
  )
    return "neutral"
  if (!hint || hint !== intent.action || hint === "updated") return "neutral"
  if (
    hint === "changed" &&
    intent.previous === intent.plan &&
    intent.previousInterval === intent.interval
  )
    return "neutral"
  if (hint === "subscribed" && intent.previous !== null) return "neutral"
  if (
    !sub ||
    !intent.plan ||
    !intent.interval ||
    sub.plan?.id !== intent.plan ||
    account.plan?.id !== intent.plan ||
    sub.interval !== intent.interval ||
    !["active", "trialing"].includes(sub.status)
  )
    return "pending"
  if (hint === "changed") return "changed"
  return sub.status === "trialing" ? "trial" : "active"
}
