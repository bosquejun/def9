"use client"

import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetTitle,
  SheetHeader,
  SheetDescription,
} from "@def9/ui/components/sheet"
import { Button } from "@def9/ui/components/button"
import {
  AlertDialog,
  AlertDialogTrigger,
  AlertDialogContent,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogCancel,
} from "@def9/ui/components/alert-dialog"
export default function Example() {
  return (
    <div className="flex flex-wrap gap-space-small">
      <Sheet>
        <SheetTrigger render={<Button variant="outline" />}>
          Details
        </SheetTrigger>
        <SheetContent>
          <SheetHeader>
            <SheetTitle>Release notes</SheetTitle>
            <SheetDescription>Last saved by Jo.</SheetDescription>
          </SheetHeader>
        </SheetContent>
      </Sheet>
      <AlertDialog>
        <AlertDialogTrigger render={<Button variant="destructive" />}>
          Delete draft
        </AlertDialogTrigger>
        <AlertDialogContent>
          <AlertDialogTitle>Delete this draft?</AlertDialogTitle>
          <AlertDialogDescription>
            This preview keeps your draft.
          </AlertDialogDescription>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  )
}
