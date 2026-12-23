"use client"
import { useRef, useState } from "react"
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogFooter,
} from "@def9/ui/components/alert-dialog"

const saved = "The team can now sort tasks by priority."

export default function Example() {
  const editor = useRef<HTMLTextAreaElement>(null)
  const [open, setOpen] = useState(false)
  const [draft, setDraft] = useState(
    saved + " We also added keyboard shortcuts."
  )
  const changed = draft !== saved
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <div className="grid gap-space-medium">
        <label className="grid gap-space-small text-sm font-medium">
          Release notes
          <textarea
            ref={editor}
            className="h-32 resize-none rounded-sm border border-border bg-card p-space-medium text-sm font-normal focus-visible:outline-2"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
          />
        </label>
        <div className="flex flex-wrap items-center justify-between gap-space-small">
          <span role="status" className="text-xs text-muted-foreground">
            {changed ? "Unsaved changes" : "Saved version"}
          </span>
          <AlertDialogTrigger
            disabled={!changed}
            className="rounded-sm border border-input bg-card px-space-medium py-space-small text-sm font-medium shadow-xs hover:bg-accent focus-visible:outline-2 disabled:opacity-50"
          >
            Discard draft
          </AlertDialogTrigger>
        </div>
      </div>
      <AlertDialogContent finalFocus={editor}>
        <AlertDialogTitle>Discard changes?</AlertDialogTitle>
        <AlertDialogDescription>
          Your saved version will stay intact.
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setDraft(saved)
              setOpen(false)
            }}
          >
            Discard
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
