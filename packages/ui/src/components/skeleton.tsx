import { Label } from "@def9/ui/components/label"
import { cn } from "@def9/ui/lib/utils"

const plate = "def9-skeleton relative overflow-hidden rounded-sm"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(plate, className)}
      {...props}
    />
  )
}

/**
 * Stands in for words. It sits on a line of the text around it, so the line is
 * as tall as it will be with the words. Set its width to theirs.
 */
function SkeletonText({ className, ...props }: React.ComponentProps<"span">) {
  return (
    <span
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        plate,
        "inline-block h-[0.75em] w-24 max-w-full align-middle",
        className
      )}
      {...props}
    />
  )
}

/** Stands in for a button, as tall as one of the same size. */
function SkeletonButton({
  size = "default",
  className,
  ...props
}: React.ComponentProps<"span"> & { size?: "default" | "sm" }) {
  return (
    <span
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        plate,
        "inline-block w-24 shrink-0 align-middle pointer-coarse:h-11",
        size === "sm" ? "h-7" : "h-8",
        className
      )}
      {...props}
    />
  )
}

/** Stands in for a `LabelledInput`, whose label and hint are already known. */
function SkeletonField({ label, hint }: { label: string; hint?: string }) {
  return (
    <div className="grid min-w-0 gap-space-xsmall">
      <Label>{label}</Label>
      <Skeleton className="h-8 w-full pointer-coarse:h-11" />
      {hint ? <p className="text-sm text-muted-foreground">{hint}</p> : null}
    </div>
  )
}

/**
 * Says once that something is loading, and hides the shapes standing in for it
 * from screen readers and the keyboard. It adds no box of its own, so what's
 * inside is laid out as if it were a child of the element around it.
 */
function SkeletonGroup({
  label = "Loading…",
  children,
}: {
  label?: string
  children: React.ReactNode
}) {
  return (
    <div role="status" className="contents">
      <span className="sr-only">{label}</span>
      <div aria-hidden="true" inert className="contents">
        {children}
      </div>
    </div>
  )
}

export { Skeleton, SkeletonText, SkeletonButton, SkeletonField, SkeletonGroup }
