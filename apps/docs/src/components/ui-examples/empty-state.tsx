"use client"

import { Search01Icon } from "@hugeicons/core-free-icons"
import { EmptyState } from "@def9/ui/components/empty-state"

export default function Example() {
  return (
    <EmptyState
      layout="stacked"
      icon={Search01Icon}
      heading="No matching tasks"
    >
      Try a shorter search or clear your filters.
    </EmptyState>
  )
}
