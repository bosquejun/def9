import * as React from "react"
import { fieldSurface } from "@def9/ui/lib/control"
import { cn } from "@def9/ui/lib/utils"

function Textarea({ className, ...props }: React.ComponentProps<"textarea">) {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        fieldSurface,
        "min-h-20 w-full resize-y py-space-small",
        className
      )}
      {...props}
    />
  )
}

export { Textarea }
