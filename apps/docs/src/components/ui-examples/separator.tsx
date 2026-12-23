"use client"
import { Separator } from "@def9/ui/components/separator"
export default function Example() {
  return (
    <div className="grid gap-space-medium text-sm">
      <span className="font-medium">Workspace settings</span>
      <Separator />
      <span className="text-muted-foreground">Personal settings</span>
    </div>
  )
}
