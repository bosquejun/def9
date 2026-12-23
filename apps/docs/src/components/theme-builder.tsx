"use client"

import { Button } from "@def9/ui/components/button"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import { useState, type CSSProperties } from "react"

export function ThemeBuilder() {
  const [primary, setPrimary] = useState("")
  const [foreground, setForeground] = useState("")
  const valid = (value: string) => /^#[a-f0-9]{6}$/i.test(value)
  const error = (value: string) =>
    value && !valid(value) ? "Enter a six-digit hex color." : undefined
  const ready = valid(primary) && valid(foreground)
  const css = ready
    ? `:root, :root.dark {
  --primary: ${primary};
  --primary-foreground: ${foreground};
  --primary-hover: color-mix(in srgb, var(--primary), var(--foreground) 8%);
  --primary-pressed: color-mix(in srgb, var(--primary), var(--foreground) 14%);
}`
    : ""
  return (
    <div className="not-prose grid gap-space-large rounded-lg border p-space-large">
      <div className="grid gap-space-medium sm:grid-cols-2">
        <LabelledInput
          label="Button background"
          value={primary}
          error={error(primary)}
          placeholder="#RRGGBB"
          onChange={(e) => setPrimary(e.target.value)}
        />
        <LabelledInput
          label="Button text"
          value={foreground}
          error={error(foreground)}
          placeholder="#RRGGBB"
          onChange={(e) => setForeground(e.target.value)}
        />
      </div>
      <div
        className="flex flex-wrap items-center gap-space-medium rounded-md bg-muted p-space-large"
        style={
          ready
            ? ({
                "--primary": primary,
                "--primary-foreground": foreground,
                "--primary-hover":
                  "color-mix(in srgb, var(--primary), var(--foreground) 8%)",
                "--primary-pressed":
                  "color-mix(in srgb, var(--primary), var(--foreground) 14%)",
              } as CSSProperties)
            : undefined
        }
      >
        <Button>Save changes</Button>
        <span className="text-sm">
          {ready ? "Custom colors" : "Default colors"}
        </span>
      </div>
      {ready && (
        <>
          <pre className="overflow-auto text-xs">{css}</pre>
          <a
            className="text-blueprint-hover underline"
            href={"data:text/css;charset=utf-8," + encodeURIComponent(css)}
            download="theme.css"
          >
            Download theme.css
          </a>
        </>
      )}
    </div>
  )
}
