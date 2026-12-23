"use client"
import { Input } from "@def9/ui/components/input"
export default function Example() {
  return (
    <label className="grid gap-space-xsmall text-sm font-medium">
      Email address
      <Input
        type="email"
        className="font-normal"
        name="email"
        autoComplete="email"
        placeholder="jo@example.com"
      />
    </label>
  )
}
