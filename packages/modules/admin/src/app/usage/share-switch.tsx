import { Switch } from "@def9/ui/components/switch"
import { useId } from "react"

/** Whether the app shares usage data, and what that means. */
export function ShareSwitch({
  checked,
  onChange,
  disabled = false,
}: {
  checked: boolean
  onChange: (checked: boolean) => void
  disabled?: boolean
}) {
  const id = useId()
  return (
    <label className="flex cursor-pointer items-start justify-between gap-space-large rounded-md border px-space-large py-space-medium transition-colors duration-100 hover:bg-surface-interactive">
      <span className="grid min-w-0 gap-space-xsmall">
        <span id={id} className="text-sm font-medium">
          Share anonymous usage data
        </span>
        <span
          id={`${id}-about`}
          className="text-[0.8125rem] text-pretty text-muted-foreground"
        >
          Which of Def9’s modules this app has, and how often their screens are
          opened, under a random ID. Never names, emails or content.
        </span>
      </span>
      <Switch
        aria-labelledby={id}
        aria-describedby={`${id}-about`}
        className="shrink-0"
        checked={checked}
        onCheckedChange={onChange}
        disabled={disabled}
      />
    </label>
  )
}

/** Leads to every field that is sent. */
export function UsageDocsLink() {
  return (
    <a
      href="https://def9.dev/docs/telemetry"
      target="_blank"
      rel="noreferrer"
      className="text-sm text-blueprint-hover underline-offset-4 hover:underline"
    >
      See everything Def9 collects
      <span className="sr-only"> (opens a new tab)</span>
    </a>
  )
}
