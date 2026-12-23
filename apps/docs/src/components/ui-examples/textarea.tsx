"use client"
import { Textarea } from "@def9/ui/components/textarea"
export default function Example() {
  return (
    <label className="grid gap-space-small">
      Release notes
      <Textarea name="notes" rows={4} placeholder="What changed?" />
    </label>
  )
}
