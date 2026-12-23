import type { ReactNode } from "react"
import type { z } from "zod"

import type { Subscription } from "../contract/schemas.ts"
import { priceText } from "./format.ts"
import { nextStep, SubscriptionBadge } from "./status.tsx"

/**
 * A plan's name and state, with what it costs and what comes next at the
 * right. What else there is to say goes under the name.
 */
export function PlanHeading({
  id,
  name,
  subscription,
  children,
}: {
  id?: string
  name: string
  subscription: z.output<typeof Subscription> | null
  children?: ReactNode
}) {
  const price = subscription && priceText(subscription)
  const next = subscription && nextStep(subscription)
  return (
    <div className="grid grid-cols-[minmax(0,1fr)_auto] items-start gap-x-space-large text-sm">
      <div className="grid gap-space-xsmall">
        <h2
          id={id}
          className="flex flex-wrap items-center gap-space-small text-base font-semibold wrap-anywhere"
        >
          {name}
          {subscription ? (
            <SubscriptionBadge status={subscription.status} />
          ) : null}
        </h2>
        {children}
      </div>
      <div className="grid gap-space-xsmall text-right tabular-nums">
        {price ? <p className="text-base font-medium">{price}</p> : null}
        {next ? <p className="text-muted-foreground">{next}</p> : null}
      </div>
    </div>
  )
}
