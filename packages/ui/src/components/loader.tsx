import { cn } from "@def9/ui/lib/utils"

/** The loading state for a page or a section inside the current shell. */
export function Loader({
  label = "Loading…",
  className,
}: {
  label?: string
  className?: string
}) {
  return (
    <div
      role="status"
      className={cn("grid min-h-32 place-items-center", className)}
    >
      <span className="def9-loader-art" aria-hidden="true" />
      <span className="sr-only">{label}</span>
    </div>
  )
}

/** Centers the loader in the available workspace while a route loads. */
export function PageLoader() {
  return <Loader className="h-full min-h-0 flex-1" />
}

/** Full-window loading while the app or its session initializes. */
export function SplashLoader() {
  return (
    <div className="app-shell def9-splash">
      <Loader />
    </div>
  )
}
