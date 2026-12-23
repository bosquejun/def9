import { Badge } from "@def9/ui/components/badge"
import type { ComponentProps } from "react"
import type { z } from "zod"

import type { Invoice, Subscription } from "../contract/schemas.ts"
import { formatDate } from "./format.ts"

type Tone = ComponentProps<typeof Badge>["variant"]
type Sub = z.output<typeof Subscription>
type Bill = z.output<typeof Invoice>

const subscriptions: Record<Sub["status"], { label: string; tone: Tone }> = {
  active: { label: "Active", tone: "success" },
  trialing: { label: "Trial", tone: "info" },
  past_due: { label: "Past due", tone: "warning" },
  unpaid: { label: "Unpaid", tone: "destructive" },
  incomplete: { label: "Incomplete", tone: "warning" },
  paused: { label: "Paused", tone: "default" },
  canceled: { label: "Ended", tone: "default" },
}

const invoices: Record<Bill["status"], { label: string; tone: Tone }> = {
  open: { label: "Open", tone: "info" },
  paid: { label: "Paid", tone: "success" },
  uncollectible: { label: "Uncollectible", tone: "destructive" },
  void: { label: "Void", tone: "default" },
}

const choices = <Status extends string>(
  states: Record<Status, { label: string }>
) =>
  Object.entries<{ label: string }>(states).map(([value, { label }]) => ({
    value: value as Status,
    label,
  }))

/** What to filter a list by, in the order to offer it. */
export const subscriptionStatuses = choices(subscriptions)
export const invoiceStatuses = choices(invoices)

export function SubscriptionBadge({ status }: Pick<Sub, "status">) {
  const { label, tone } = subscriptions[status]
  return <Badge variant={tone}>{label}</Badge>
}

export function InvoiceBadge({
  status,
  attempts,
}: Pick<Bill, "status" | "attempts">) {
  const failed = status === "open" && attempts > 0
  const { label, tone } = failed
    ? { label: "Payment failed", tone: "warning" as const }
    : invoices[status]
  return <Badge variant={tone}>{label}</Badge>
}

const reasons: Partial<Record<Sub["status"], string>> = {
  past_due: "The last payment failed",
  paused: "It’s paused",
  incomplete: "It hasn’t started yet",
}

/** Why canceling can't wait for the end of a period that is paid for. */
export const whyAtOnce = (status: Sub["status"]) =>
  reasons[status] ?? "It isn’t paid for"

/** What happens to a subscription next, and when. */
export function nextStep({
  status,
  trialEndsAt,
  periodEndsAt,
  endsAt,
}: Pick<Sub, "status" | "trialEndsAt" | "periodEndsAt" | "endsAt">) {
  if (status === "canceled") return null
  if (endsAt) return `Ends on ${formatDate(endsAt)}`
  if (trialEndsAt) return `First payment on ${formatDate(trialEndsAt)}`
  if (status === "active" && periodEndsAt) {
    return `Renews on ${formatDate(periodEndsAt)}`
  }
  return null
}
