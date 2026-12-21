import { BlockDrawing, Footprint } from "@def9/ui/components/block"
import type { ReactNode } from "react"

/**
 * What a page shows before it has anything to list: the outline of a block
 * that isn't there yet, and a sentence on how the first one arrives.
 */
export function EmptyState({ children }: { children: ReactNode }) {
  return (
    <div className="flex items-center gap-space-large py-space-small">
      <BlockDrawing className="w-20" depth={0}>
        <Footprint />
      </BlockDrawing>
      <p className="max-w-prose min-w-0 text-sm text-pretty text-muted-foreground">
        {children}
      </p>
    </div>
  )
}
