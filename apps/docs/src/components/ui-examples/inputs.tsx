"use client"

import { LabelledInput } from "@def9/ui/components/labelled-input"
import { Label } from "@def9/ui/components/label"
import { Input } from "@def9/ui/components/input"
import { Textarea } from "@def9/ui/components/textarea"
export default function Example() {
  return (
    <div className="grid gap-space-small">
      <LabelledInput
        label="Project"
        hint="Visible to the whole team."
        defaultValue="Launch"
      />
      <Label htmlFor="owner">Owner</Label>
      <Input id="owner" type="email" placeholder="you@example.com" />
      <Label htmlFor="notes">Notes</Label>
      <Textarea id="notes" rows={2} />
    </div>
  )
}
