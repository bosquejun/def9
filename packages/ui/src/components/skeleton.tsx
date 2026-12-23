import { cn } from "@def9/ui/lib/utils"

function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      aria-hidden="true"
      data-slot="skeleton"
      className={cn(
        "def9-skeleton relative overflow-hidden rounded-sm",
        className
      )}
      {...props}
    />
  )
}

export { Skeleton }
