"use client"
import { Label } from "@def9/ui/components/label"
import { useId } from "react"
export default function Example() {
  const id = useId()
  return (
    <div className="grid gap-space-small">
      <Label htmlFor={id}>Workspace</Label>
      <input id={id} className="rounded-md border p-space-small" />
    </div>
  )
}
