"use client"

import { Skeleton } from "@def9/ui/components/skeleton"

export default function Example() {
  return (
    <div role="status" className="grid gap-space-large">
      <span className="sr-only">Loading team members</span>
      {["w-28", "w-36", "w-24"].map((width) => (
        <div key={width} className="flex items-center gap-space-medium">
          <Skeleton className="size-9 shrink-0 rounded-full" />
          <div className="grid min-w-0 flex-1 gap-space-small">
            <Skeleton className={`h-3 max-w-full ${width}`} />
            <Skeleton className="h-2.5 w-4/5" />
          </div>
          <Skeleton className="h-5 w-14 rounded-full" />
        </div>
      ))}
    </div>
  )
}
