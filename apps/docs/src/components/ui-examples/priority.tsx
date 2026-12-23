"use client"
import { useId } from "react"

import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"

const priorities = [
  { value: "normal", label: "Normal" },
  { value: "high", label: "High" },
]

export default function PriorityField() {
  const id = useId()
  return (
    <div className="grid gap-space-small">
      <label className="text-sm font-medium" htmlFor={id}>
        Priority
      </label>
      <Select name="priority" items={priorities} defaultValue="normal">
        <SelectTrigger aria-label="Priority" id={id} className="w-full">
          <SelectValue placeholder="Choose a priority" />
        </SelectTrigger>
        <SelectContent>
          {priorities.map(({ value, label }) => (
            <SelectItem key={value} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
