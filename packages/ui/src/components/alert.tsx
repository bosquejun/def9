import type { ComponentProps } from "react"
import { cn } from "@def9/ui/lib/utils"

const severityLabels = {
  info: "Information",
  success: "Success",
  warning: "Warning",
  error: "Error",
}
type Severity = keyof typeof severityLabels

/** Severity describes the content. Use role="alert" only for urgent live updates. */
function Alert({
  className,
  variant,
  severity,
  children,
  ...props
}: ComponentProps<"div"> & {
  severity?: Severity
  /** Existing variant names continue to work. An explicit severity takes priority. */
  variant?: "default" | "destructive" | Severity | null
}) {
  const tone = severity ?? variant ?? "default"
  const level = tone === "destructive" ? "error" : tone
  return (
    <div
      data-slot="alert"
      data-severity={level === "default" ? undefined : level}
      className={cn(
        "group/alert relative grid w-full min-w-0 items-start gap-x-space-small gap-y-space-xsmall rounded-md border bg-surface-elevated px-space-medium py-space-medium text-left text-sm wrap-anywhere text-foreground has-[>svg]:grid-cols-[auto_minmax(0,1fr)] [&>svg]:row-start-1 [&>svg]:mt-px [&>svg]:size-4.5",
        // On a wide admin page the action sits at the right of the text.
        "@2xl/main:has-[>[data-slot=alert-action]]:grid-cols-[minmax(0,1fr)_auto] @2xl/main:has-[>[data-slot=alert-action]]:gap-x-space-large @2xl/main:has-[>svg]:has-[>[data-slot=alert-action]]:grid-cols-[auto_minmax(0,1fr)_auto] @2xl/main:has-[>svg]:has-[>[data-slot=alert-action]]:gap-x-space-small",
        level !== "default" && "pl-space-xlarge",
        className
      )}
      {...props}
    >
      {level !== "default" && (
        <span className="sr-only">{severityLabels[level]}. </span>
      )}
      {children}
    </div>
  )
}

function AlertTitle({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-title"
      className={cn(
        "leading-5 font-semibold group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground",
        className
      )}
      {...props}
    />
  )
}

function AlertDescription({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-description"
      className={cn(
        "text-sm/relaxed text-pretty text-foreground/80 group-has-[>svg]/alert:col-start-2 [&_a]:underline [&_a]:underline-offset-3 [&_a]:hover:text-foreground [&_p:not(:last-child)]:mb-space-small",
        className
      )}
      {...props}
    />
  )
}

function AlertAction({ className, ...props }: ComponentProps<"div">) {
  return (
    <div
      data-slot="alert-action"
      className={cn(
        "mt-space-xsmall justify-self-start text-foreground group-has-[>svg]/alert:col-start-2 @2xl/main:col-start-2 @2xl/main:row-span-2 @2xl/main:row-start-1 @2xl/main:mt-0 @2xl/main:self-center @2xl/main:group-has-[>svg]/alert:col-start-3",
        className
      )}
      {...props}
    />
  )
}

export { Alert, AlertTitle, AlertDescription, AlertAction }
