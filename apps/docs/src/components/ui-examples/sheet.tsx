"use client"
import {
  Sheet,
  SheetTrigger,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetDescription,
} from "@def9/ui/components/sheet"
export default function Example() {
  return (
    <Sheet>
      <SheetTrigger className="rounded-md border px-space-medium py-space-small">
        View details
      </SheetTrigger>
      <SheetContent>
        <SheetHeader>
          <SheetTitle>Release notes</SheetTitle>
          <SheetDescription>Last edited by Jo Cruz.</SheetDescription>
        </SheetHeader>
      </SheetContent>
    </Sheet>
  )
}
