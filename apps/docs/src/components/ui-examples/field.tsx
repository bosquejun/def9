"use client"
import { Field, FieldLabel, FieldDescription } from "@def9/ui/components/field"
import { useId } from "react"
export default function Example() {
  const id = useId()
  return (
    <Field>
      <FieldLabel htmlFor={id}>Team name</FieldLabel>
      <input
        className="rounded-md border p-space-small"
        id={id}
        aria-describedby={id + "-hint"}
      />
      <FieldDescription id={id + "-hint"}>
        Shown on invitations.
      </FieldDescription>
    </Field>
  )
}
