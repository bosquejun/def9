import { Badge } from "@def9/ui/components/badge"
import type { ReactNode } from "react"

/** Blue for both, and solid for an extension, which there are fewer of. */
export function TypeBadge({
  extension,
  children,
}: {
  extension: boolean
  children: ReactNode
}) {
  return (
    <Badge
      variant="info"
      className={
        extension
          ? "border-transparent bg-blueprint-solid text-blueprint-foreground"
          : undefined
      }
    >
      {children}
    </Badge>
  )
}
