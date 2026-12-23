import type { ReactNode } from "react"
import { useShell } from "./context.ts"
import { cn } from "@def9/ui/lib/utils"

export function Brand({
  children,
  className,
}: {
  children: ReactNode
  className: string
}) {
  const { branding, title } = useShell()
  if (!branding?.logo) return children
  return (
    <span className={cn("inline-flex max-w-full min-w-0", className)}>
      <img
        className={cn(
          "h-full max-w-full object-contain",
          branding.logoDark && "dark:hidden"
        )}
        src={branding.logo}
        alt={title}
      />
      {branding.logoDark && (
        <img
          className="hidden h-full max-w-full object-contain dark:block"
          src={branding.logoDark}
          alt={title}
        />
      )}
    </span>
  )
}
