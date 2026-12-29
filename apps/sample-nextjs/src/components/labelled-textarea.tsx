import { Label } from "@def9/ui/components/label"
import { Textarea } from "@def9/ui/components/textarea"
import { useId } from "react"

/** Like LabelledInput from @def9/ui, for longer text. */
export function LabelledTextarea({
  label,
  hint,
  error,
  ...props
}: {
  name: string
  label: string
  hint?: string
  error?: string
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div className="grid gap-space-xsmall">
      <Label htmlFor={id}>{label}</Label>
      <Textarea
        {...props}
        id={id}
        aria-invalid={error ? true : undefined}
        aria-describedby={note ? `${id}-note` : undefined}
      />
      {note ? (
        <p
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
