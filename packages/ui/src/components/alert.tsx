import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "@def9/ui/lib/utils"

const alertVariants = cva(
  "group/alert grid w-full items-start gap-x-space-small gap-y-space-xsmall rounded-lg border bg-surface-elevated px-space-medium py-space-small text-left text-sm has-[>svg]:grid-cols-[auto_minmax(0,1fr)] [&>svg]:row-start-1 [&>svg]:mt-px [&>svg]:size-4",
  {
    variants: {
      variant: {
        default: "text-foreground",
        info: "border-blueprint/30 text-blueprint-hover",
        success: "border-success/30 text-success",
        warning: "border-warning/30 text-warning",
        destructive: "border-error/30 text-error",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Alert({
  className,
  variant,
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof alertVariants>) {
  return (
    <div
      data-slot="alert"
      className={cn(alertVariants({ variant }), className)}
      {...props}
    />
  )
}

function AlertTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "font-medium group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm/relaxed text-pretty text-muted-foreground group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-space-small",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn(
        "mt-space-xsmall justify-self-start text-foreground group-has-[>svg]/alert:col-start-2",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
