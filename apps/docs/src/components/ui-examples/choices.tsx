"use client"
import { Checkbox } from "@def9/ui/components/checkbox"
export default function Example() {
  return (
    <label className="flex items-center gap-space-small">
      <Checkbox aria-label="Include completed tasks" defaultChecked />
      Include completed tasks
    </label>
  )
}
