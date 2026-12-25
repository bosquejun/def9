import { Badge } from "@def9/ui/components/badge"
import type { ReactNode } from "react"

/**
 * Blue for what adds to an app, and solid for an extension, which there are
 * fewer of. An adapter only connects an app, so it's plain.
 */
export function TypeBadge({
  type,
  children = type,
}: {
  type: string
  children?: ReactNode
}) {
  return (
    <Badge
      variant={type === "Adapter" ? "outline" : "info"}
      className={
        type === "Extension"
          ? "border-transparent bg-blueprint-solid text-blueprint-foreground"
          : undefined
      }
    >
      {children}
    </Badge>
  )
}
