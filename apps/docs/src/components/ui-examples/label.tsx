"use client"
import { Label } from "@def9/ui/components/label"
import { useId } from "react"
export default function Example() {
  const id = useId()
  return (
    <div className="grid gap-space-small">
      <Label htmlFor={id}>Workspace</Label>
      <input
        id={id}
        className="h-8 rounded-sm border border-border bg-card px-space-medium text-sm focus-visible:outline-2 dark:bg-input/30 pointer-coarse:h-11"
      />
    </div>
  )
}
