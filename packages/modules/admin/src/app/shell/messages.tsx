import { Def9Error } from "@def9/client"
import { Logo } from "@def9/ui/components/logo"
import { Skeleton } from "@def9/ui/components/skeleton"
import type { ReactNode } from "react"

import { useShell } from "./context.ts"
import { ThemeMenu } from "../theme/theme-menu.tsx"

/** Waits a moment before it shows, so a fast page doesn't flicker. */
const appear = "animate-in delay-300 duration-200 fill-mode-backwards fade-in"

export function Loading() {
  return (
    <p role="status" className={`${appear} text-sm text-muted-foreground`}>
      Loading…
    </p>
  )
}

/** Stands in for a page, or for a section of one, with the same outline. */
export function ContentSkeleton({ part }: { part: "page" | "section" }) {
  return (
    <div role="status" className={`${appear} grid gap-space-large`}>
      <span className="sr-only">Loading…</span>
      <Skeleton className={part === "page" ? "h-8 w-40" : "h-6 w-32"} />
      <div className="grid gap-space-medium">
        {Array.from({ length: part === "page" ? 8 : 4 }, (_, index) => (
          <Skeleton key={index} className="h-7" />
        ))}
      </div>
    </div>
  )
}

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
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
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

/** The frame around what shows before the admin itself, such as sign-in. */
export function Centered({ children }: { children: ReactNode }) {
  const { title } = useShell()
  return (
    <div className="app-shell flex min-h-svh flex-col">
      <header className="flex h-13 shrink-0 items-center justify-between gap-space-medium px-space-large">
        <span className="truncate text-sm font-semibold">{title}</span>
        <ThemeMenu />
      </header>
      <main className="mx-auto grid w-full max-w-sm flex-1 content-center gap-space-large px-space-large py-space-xxlarge">
        <Logo className="-ml-space-small h-14 justify-self-start" />
        {children}
      </main>
      {/* As tall as the header, so the content sits in the true middle. */}
      <div aria-hidden className="h-13 shrink-0" />
    </div>
  )
}
