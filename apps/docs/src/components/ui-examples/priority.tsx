"use client"
import { useId } from "react"
import { Field, FieldLabel } from "@def9/ui/components/field"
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
    <Field>
      <FieldLabel htmlFor={id}>Priority</FieldLabel>
      <Select name="priority" items={priorities} defaultValue="normal">
        <SelectTrigger id={id} className="w-full">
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
    </Field>
  )
}
