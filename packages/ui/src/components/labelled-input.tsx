import { useId, type ComponentProps, type ReactNode } from "react"

import { Label } from "@def9/ui/components/label"
import { Input } from "@def9/ui/components/input"
import { cn } from "@def9/ui/lib/utils"

/** A text input with its label, and a hint that an error replaces. */
export function LabelledInput({
  label,
  hint,
  error,
  end,
  className,
  ...props
}: Omit<ComponentProps<typeof Input>, "id"> & {
  label: string
  hint?: ReactNode
  error?: string
  /** A control drawn inside the input's trailing edge. */
  end?: ReactNode
}) {
  const id = useId()
  const note = error ?? hint
  return (
    <div
      data-slot="labelled-input"
      className="grid min-w-0 gap-space-xsmall wrap-anywhere"
    >
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <Input
          {...props}
          // Room for a 44px control, so the text never runs under it.
          className={end ? cn(className, "pe-11") : className}
          id={id}
          aria-invalid={error ? true : undefined}
          aria-describedby={note ? `${id}-note` : undefined}
        />
        {end ? (
          <div className="absolute inset-y-0 end-0 flex items-center">
            {end}
          </div>
        ) : null}
      </div>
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
