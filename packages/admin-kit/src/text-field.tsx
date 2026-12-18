import { LabelledInput } from "@def9/ui/components/labelled-input"
import type { AnyFieldApi } from "@tanstack/react-form"
import type { ComponentProps } from "react"

type TextFieldProps = Omit<
  ComponentProps<typeof LabelledInput>,
  "value" | "onChange" | "onBlur" | "name" | "error"
> & { field: AnyFieldApi }

/** A validator gives a string for a server error, and an issue for a schema's. */
function messageOf(error: unknown) {
  if (typeof error === "string") return error
  if (typeof error === "object" && error !== null && "message" in error) {
    return String(error.message)
  }
  return undefined
}

/**
 * A labelled text input bound to a TanStack Form field. It doesn't report blur,
 * because that clears the messages of the last submit. Pressing a button would
 * then move it from under the pointer, and the click would miss.
 */
export function TextField({ field, ...props }: TextFieldProps) {
  return (
    <LabelledInput
      {...props}
      name={field.name}
      value={field.state.value as string}
      onChange={(event) => field.handleChange(event.target.value)}
      error={field.state.meta.errors.map(messageOf).find(Boolean)}
    />
  )
}
