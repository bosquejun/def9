import type { ReactNode } from "react"

export function PageTitle({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <header className="mb-space-xlarge grid gap-space-xsmall">
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-pretty text-muted-foreground">{children}</p>
    </header>
  )
}
