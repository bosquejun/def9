import { useId, type ComponentProps, type ReactNode } from "react"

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
    <div className="grid gap-space-xsmall">
      <label htmlFor={id} className="text-sm font-medium">
        {label}
      </label>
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
