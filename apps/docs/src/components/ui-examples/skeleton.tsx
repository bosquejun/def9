"use client"
import { Skeleton } from "@def9/ui/components/skeleton"
export default function Example() {
  return (
    <div className="grid gap-space-medium" aria-hidden>
      <Skeleton className="h-5 w-2/3" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-4/5" />
    </div>
  )
}
