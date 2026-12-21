import { Logo } from "@def9/ui/components/logo"
import type { ReactNode } from "react"

/** The frame of the pages a visitor sees before signing in. */
export function AccountPage({
  title,
  description,
  children,
}: {
  title: string
  description: ReactNode
  children: ReactNode
}) {
  return (
    <div className="app-shell blueprint-sheet blueprint-sheet-clear flex min-h-svh flex-col">
      <p className="flex h-13 shrink-0 items-center px-space-large text-sm font-semibold">
        Def9 Sample
      </p>
      <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-space-large px-space-large py-space-xxlarge">
        <Logo className="h-14 justify-self-start" />
        <header className="grid gap-space-xsmall">
          <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
          <p className="text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        </header>
        {children}
      </main>
      {/* As tall as the header, so the content sits in the true middle. */}
      <div aria-hidden className="h-13 shrink-0" />
    </div>
  )
}
