"use client"
import { Textarea } from "@def9/ui/components/textarea"
export default function Example() {
  return (
    <label className="grid gap-space-xsmall text-sm font-medium">
      Release notes
      <Textarea
        className="font-normal"
        name="notes"
        rows={4}
        placeholder="What changed?"
      />
    </label>
  )
}
