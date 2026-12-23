"use client"
import { Switch } from "@def9/ui/components/switch"
export default function Example() {
  return (
    <div className="grid gap-space-large">
      <label className="flex items-center gap-space-small">
        <Switch aria-label="Email notifications" defaultChecked />
        Email notifications
      </label>
      <label className="flex items-center gap-space-small">
        <Switch size="sm" aria-label="Weekly summary" />
        Weekly summary
      </label>
    </div>
  )
}
