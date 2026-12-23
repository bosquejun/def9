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
      <SheetTrigger className="rounded-sm border border-input bg-card px-space-medium py-space-small text-sm font-medium shadow-xs hover:bg-accent focus-visible:outline-2">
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
