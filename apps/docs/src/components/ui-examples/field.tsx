"use client"
import { Field, FieldLabel, FieldDescription } from "@def9/ui/components/field"
import { useId } from "react"
export default function Example() {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>Team name</FieldLabel>
      <input
        className="h-8 rounded-sm border border-border bg-card px-space-medium text-sm focus-visible:outline-2 dark:bg-input/30 pointer-coarse:h-11"
        id={id}
        aria-describedby={id + "-hint"}
      />
      <FieldDescription id={id + "-hint"}>
        Shown on invitations.
      </FieldDescription>
    </Field>
  )
}
