import { Button } from "@def9/ui/components/button"
import { useContext, type ReactNode } from "react"
import { createPortal } from "react-dom"

import { FloatingAreaContext } from "./context.ts"

/**
 * A pill in the accent, at the bottom center of the workspace while the page
 * scrolls under it, while a form holds choices that aren't saved yet: how many, Discard and Save.
 * Render it only while there are changes or an error. It leaves room below
 * the page's content, so the pill never covers the last row.
 */
export function UnsavedChanges({
  count,
  error,
  saving = false,
  saveLabel = "Save",
  onDiscard,
  onSave,
}: {
  /** How many choices differ from what's saved. */
  count: number
  /** Why the last save failed, shown in place of the count. */
  error?: ReactNode
  saving?: boolean
  /** Names what Save does, such as "Save permissions". */
  saveLabel?: string
  onDiscard: () => void
  onSave: () => void
}) {
  const area = useContext(FloatingAreaContext)
  const bar = (
    <div
      role="region"
      aria-label="Unsaved changes"
      className="pointer-events-auto flex max-w-full animate-in items-center gap-space-xsmall rounded-full bg-blueprint-solid py-space-xsmall pr-space-xsmall pl-space-large text-sm text-blueprint-foreground shadow-lg shadow-blueprint/25 duration-300 ease-[cubic-bezier(0.16,1,0.3,1)] zoom-in-95 fade-in slide-in-from-bottom-4 motion-reduce:animate-none"
    >
      {error ? (
        <p role="alert" className="mr-space-small min-w-0 truncate font-medium">
          {error}
        </p>
      ) : (
        <p
          className="mr-space-small min-w-0 truncate tabular-nums"
          aria-live="polite"
        >
          {count} {/* A phone has room for "1 change" beside the buttons. */}
          <span className="hidden sm:inline">unsaved </span>
          {count === 1 ? "change" : "changes"}
        </p>
      )}
      <Button
        variant="ghost"
        disabled={saving}
        className="rounded-full text-blueprint-foreground hover:bg-blueprint-foreground/15 hover:text-blueprint-foreground focus-visible:ring-blueprint-foreground/70 dark:hover:bg-blueprint-foreground/15"
        onClick={onDiscard}
      >
        Discard
      </Button>
      <Button
        disabled={saving || count === 0}
        className="rounded-full bg-blueprint-foreground text-blueprint-solid hover:bg-blueprint-foreground/90 focus-visible:ring-blueprint-foreground/70"
        onClick={onSave}
      >
        {saving ? "Saving…" : saveLabel}
      </Button>
    </div>
  )

  return (
    <>
      {/* Room below the content, as tall as the pill and its margin. */}
      <div aria-hidden className="h-16" />
      {area ? (
        createPortal(bar, area)
      ) : (
        // Outside the admin's frame, it keeps to the bottom of the window.
        <div className="pointer-events-none fixed inset-x-0 bottom-space-large z-20 flex justify-center px-space-large">
          {bar}
        </div>
      )}
    </>
  )
}
