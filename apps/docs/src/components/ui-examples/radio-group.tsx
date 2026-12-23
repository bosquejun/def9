"use client"
import { RadioGroup, RadioGroupItem } from "@def9/ui/components/radio-group"
export default function Example() {
  return (
    <RadioGroup
      aria-label="Report frequency"
      name="frequency"
      defaultValue="weekly"
    >
      {["daily", "weekly", "monthly"].map((value) => (
        <label
          key={value}
          className="flex items-center gap-space-small capitalize"
        >
          <RadioGroupItem aria-label={value} value={value} />
          {value}
        </label>
      ))}
    </RadioGroup>
  )
}
