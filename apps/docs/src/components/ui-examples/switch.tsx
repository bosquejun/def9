"use client"
import { Switch } from "@def9/ui/components/switch"
export default function Example() {
  return (
    <label className="flex items-center gap-space-small">
      <Switch defaultChecked />
      Email notifications
    </label>
  )
}
