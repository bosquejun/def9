import { TenantAvatar, useTenant } from "@def9/admin-kit"
import { Def9Error } from "@def9/client"
import { Logo } from "@def9/ui/components/logo"
import type { ReactNode } from "react"

import { useTabTitle } from "../brand/tab.ts"
import { Brand } from "./brand.tsx"
import { useShell } from "./context.ts"
import { ThemeMenu } from "../theme/theme-menu.tsx"

/** A heading and what to do next, in place of a page or a section of one. */
export function Message({
  title,
  part = "page",
  children,
}: {
  title: string
  part?: "page" | "section"
  children: ReactNode
}) {
  return (
    <div className="grid max-w-prose justify-items-start gap-space-medium">
      {part === "page" ? (
        <h1 className="text-2xl font-semibold tracking-tight text-balance wrap-anywhere">
          {title}
        </h1>
      ) : (
        <h2 className="text-base font-semibold">{title}</h2>
      )}
      {children}
    </div>
  )
}

/** Shown in place of a screen that failed, such as while the API is down. */
export function ErrorMessage({
  error,
  part,
  children,
}: {
  error: unknown
  part?: "page" | "section"
  /** A way to try again, left out when the same request can't succeed. */
  children: ReactNode
}) {
  const missing = error instanceof Def9Error && error.kind === "not_found"
  return (
    <Message part={part} title={missing ? "Not found" : "This didn’t load"}>
      <p role="alert" className="text-sm wrap-anywhere text-muted-foreground">
        {error instanceof Def9Error
          ? error.message
          : "Something unexpected went wrong."}
      </p>
      {missing ? null : children}
    </Message>
  )
}

/**
 * The frame for tenant selection, access messages and errors, and for a
 * tenant's own sign-in screen. Its logo is the tenant's when the page is one's.
 */
export function Centered({ children }: { children: ReactNode }) {
  const { title } = useShell()
  const { brand } = useTenant()
  useTabTitle()
  return (
    <div className="app-shell blueprint-sheet blueprint-sheet-clear flex min-h-svh flex-col">
      <header className="flex h-13 shrink-0 items-center justify-between gap-space-medium px-space-large">
        <span className="truncate text-sm font-semibold">
          {brand?.name ?? title}
        </span>
        <ThemeMenu />
      </header>
      <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-space-large px-space-large py-space-xxlarge">
        {brand ? (
          <TenantAvatar {...brand} size="xl" />
        ) : (
          <Brand className="h-14 justify-self-start">
            <Logo className="h-14 justify-self-start" />
          </Brand>
        )}
        {children}
      </main>
      {/* As tall as the header, so the content sits in the true middle. */}
      <div aria-hidden className="h-13 shrink-0" />
    </div>
  )
}
