"use client"
import { useState } from "react"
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
export default function Example() {
  const [open, setOpen] = useState(false)
  const [discarded, setDiscarded] = useState(false)
  return (
    <AlertDialog open={open} onOpenChange={setOpen}>
      <AlertDialogTrigger className="rounded-md border px-space-medium py-space-small">
        Discard draft
      </AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogTitle>Discard changes?</AlertDialogTitle>
        <AlertDialogDescription>
          Your saved version will stay intact.
        </AlertDialogDescription>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setDiscarded(true)
              setOpen(false)
            }}
          >
            Discard
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
      <span role="status">{discarded ? " Draft discarded" : ""}</span>
    </AlertDialog>
  )
}
