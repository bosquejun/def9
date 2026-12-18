"use client"

import {
  Alert02Icon,
  Cancel01Icon,
  CheckmarkCircle02Icon,
  InformationCircleIcon,
  Loading03Icon,
  MultiplicationSignCircleIcon,
} from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import type { CSSProperties } from "react"
import { Toaster as Sonner, type ToasterProps } from "sonner"

function Toaster({ className, style, ...props }: ToasterProps) {
  return (
    <Sonner
      className={cn(
        "[&_[data-description]]:text-muted-foreground! [&_[data-sonner-toast]:focus-visible]:outline-2 [&_[data-sonner-toast]:focus-visible]:outline-ring",
        className
      )}
      icons={{
        success: (
          <Icon icon={CheckmarkCircle02Icon} className="size-4 text-success" />
        ),
        info: (
          <Icon
            icon={InformationCircleIcon}
            className="size-4 text-blueprint-hover"
          />
        ),
        warning: <Icon icon={Alert02Icon} className="size-4 text-warning" />,
        error: (
          <Icon
            icon={MultiplicationSignCircleIcon}
            className="size-4 text-error"
          />
        ),
        loading: (
          <Icon
            icon={Loading03Icon}
            className="size-4 motion-safe:animate-spin"
          />
        ),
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
