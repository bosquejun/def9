"use client"
import { Input } from "@def9/ui/components/input"
export default function Example() {
  return (
    <label className="grid gap-space-small text-sm">
      Email address
      <Input
        type="email"
        name="email"
        autoComplete="email"
        placeholder="jo@example.com"
      />
    </label>
  )
}
