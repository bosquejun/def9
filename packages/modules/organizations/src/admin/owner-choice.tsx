import { RadioGroup, RadioGroupItem } from "@def9/ui/components/radio-group"
import { cn } from "@def9/ui/lib/utils"
import { useId } from "react"

export type Owner = "me" | "someone-else"

const choices: { value: Owner; label: string; description: string }[] = [
  {
    value: "me",
    label: "Me",
    description: "You get full access to it, and can invite others.",
  },
  {
    value: "someone-else",
    label: "Someone else",
    description:
      "You get a link to send them. Joining with it makes them its owner.",
  },
]

/** Who gets full access to a new organization first. */
export function OwnerChoice({
  value,
  onChange,
}: {
  value: Owner
  onChange: (owner: Owner) => void
}) {
  const id = useId()
  return (
    <div className="grid gap-space-xsmall">
      <span id={id} className="text-sm leading-snug font-medium">
        Owner
      </span>
      <RadioGroup
        aria-labelledby={id}
        value={value}
        onValueChange={(owner) => onChange(owner)}
        className="sm:grid-cols-2"
      >
        {choices.map((choice) => (
          <label
            key={choice.value}
            className={cn(
              "flex cursor-pointer flex-row-reverse items-start justify-between gap-space-medium rounded-md border px-space-large py-space-medium transition-colors duration-100 hover:bg-surface-interactive",
              value === choice.value &&
                "border-blueprint/60 bg-blueprint-muted/40"
            )}
          >
            <RadioGroupItem
              value={choice.value}
              aria-labelledby={`${id}-${choice.value}`}
              aria-describedby={`${id}-${choice.value}-about`}
              className="shrink-0"
            />
            <span className="grid gap-space-xsmall">
              <span
                id={`${id}-${choice.value}`}
                className="text-sm font-medium"
              >
                {choice.label}
              </span>
              <span
                id={`${id}-${choice.value}-about`}
                className="text-[0.8125rem] text-pretty text-muted-foreground"
              >
                {choice.description}
              </span>
            </span>
          </label>
        ))}
      </RadioGroup>
    </div>
  )
}
