"use client"

import { Checkbox } from "@def9/ui/components/checkbox"
import { Switch } from "@def9/ui/components/switch"
import { RadioGroup, RadioGroupItem } from "@def9/ui/components/radio-group"
import { Label } from "@def9/ui/components/label"
export default function Example() {
  return (
    <div className="grid gap-space-large">
      <Label>
        <Switch defaultChecked />
        Email updates
      </Label>
      <RadioGroup aria-label="Frequency" defaultValue="weekly">
        <Label>
          <RadioGroupItem value="daily" />
          Daily
        </Label>
        <Label>
          <RadioGroupItem value="weekly" />
          Weekly
        </Label>
      </RadioGroup>
      <Label>
        <Checkbox />
        Include completed tasks
      </Label>
    </div>
  )
}
