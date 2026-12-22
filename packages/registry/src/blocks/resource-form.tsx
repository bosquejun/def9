"use client"
import { useState } from "react"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { LabelledInput } from "@def9/ui/components/labelled-input"
export function ResourceForm({
  initial = "",
  onSave,
  label = "Title",
}: {
  initial?: string
  label?: string
  onSave: (value: string) => Promise<void>
}) {
  const [value, setValue] = useState(initial)
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  return (
    <form
      className="grid gap-space-small"
      onSubmit={async (e) => {
        e.preventDefault()
        if (pending || !value.trim()) return
        setPending(true)
        setError("")
        try {
          await onSave(value.trim())
          if (!initial) setValue("")
        } catch {
          setError("Could not save. Try again.")
        } finally {
          setPending(false)
        }
      }}
    >
      <LabelledInput
        label={label}
        value={value}
        required
        disabled={pending}
        onChange={(e) => setValue(e.target.value)}
      />
      <FormMessage error={error} />
      <Button type="submit" disabled={pending || !value.trim()}>
        {pending ? "Saving…" : initial ? "Save changes" : "Create"}
      </Button>
    </form>
  )
}
