"use client"

import { Cancel01Icon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import type { CSSProperties } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

function Toaster({ className, style, ...props }: ToasterProps) {
  return (
    <Sonner
      className={cn(
        "def9-toaster [&_[data-description]]:text-popover-foreground/75! [&_[data-sonner-toast]:focus-visible]:outline-2 [&_[data-sonner-toast]:focus-visible]:outline-ring",
        className
      )}
      icons={{
        success: null,
        info: null,
        warning: null,
        error: null,
        loading: null,
        close: <Icon icon={Cancel01Icon} className="size-3" />,
      }}
      style={
        {
          "--normal-bg": "var(--popover)",
          "--normal-bg-hover": "var(--accent)",
          "--normal-text": "var(--popover-foreground)",
          "--normal-border": "var(--border)",
          "--border-radius": "var(--radius)",
          ...style,
        } as CSSProperties
      }
      {...props}
    />
  )
}

export { Toaster }
export { toast } from "sonner"
