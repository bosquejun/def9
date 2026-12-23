"use client"
import { Input } from "@def9/ui/components/input"
export function FilterBar({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (term: string) => void
}) {
  return (
    <Input
      type="search"
      aria-label={label}
      placeholder={label}
      value={value}
      onChange={(e) => onChange(e.target.value)}
    />
  )
}
