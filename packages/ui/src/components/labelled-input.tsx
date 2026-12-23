import { useId, type ComponentProps, type ReactNode } from "react"

import { Label } from "@def9/ui/components/label"
import { Input } from "@def9/ui/components/input"

/** A text input with its label, and a hint that an error replaces. */
export function LabelledInput({
  label,
  hint,
  error,
  ...props
}: Omit<ComponentProps<typeof Input>, "id"> & {
  label: string
  hint?: ReactNode
  error?: string
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div
      data-slot="labelled-input"
      className="grid min-w-0 gap-space-xsmall wrap-anywhere"
    >
      <Label htmlFor={id}>{label}</Label>
      <Input
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
      {note ? (
        <p
          key={error ? "error" : "hint"}
          id={`${id}-note`}
          role={error ? "alert" : undefined}
          className={
            error ? "text-sm text-error" : "text-sm text-muted-foreground"
          }
        >
          {note}
        </p>
      ) : null}
    </div>
  )
}
