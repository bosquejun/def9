import { AdminPage } from "@def9/admin-kit"
import { RadioGroup, RadioGroupItem } from "@def9/ui/components/radio-group"
import { cn } from "@def9/ui/lib/utils"
import { useId } from "react"

import { themes, useTheme, type Theme } from "../theme/theme.ts"

const choices: Record<Theme, { label: string; description: string }> = {
  dark: { label: "Dark", description: "Graphite surfaces, the default." },
  light: { label: "Light", description: "Pale surfaces for bright rooms." },
  system: {
    label: "System",
    description: "Follows this device's setting as it changes.",
  },
}

/** The admin's own settings page: how it looks on this device. */
export function Appearance() {
  const [theme, setTheme] = useTheme()
  const id = useId()
  return (
    <AdminPage
      title="Appearance"
      width="narrow"
      description="How the admin looks in this browser. Other people and devices keep their own choice."
    >
      <section className="grid gap-space-medium">
        <h2 id={id} className="text-sm font-medium">
          Theme
        </h2>
        <RadioGroup
          aria-labelledby={id}
          value={theme}
          onValueChange={(value) => setTheme(value)}
          className="sm:grid-cols-3"
        >
          {themes.map((value) => (
            <label
              key={value}
              className={cn(
                "flex cursor-pointer flex-row-reverse items-start justify-between gap-space-medium rounded-md border px-space-large py-space-medium transition-colors duration-100 hover:bg-surface-interactive",
                theme === value && "border-blueprint/60 bg-blueprint-muted/40"
              )}
            >
              <RadioGroupItem
                value={value}
                aria-labelledby={`${id}-${value}`}
                aria-describedby={`${id}-${value}-about`}
                className="shrink-0"
              />
              <span className="grid gap-space-xsmall">
                <span id={`${id}-${value}`} className="text-sm font-medium">
                  {choices[value].label}
                </span>
                <span
                  id={`${id}-${value}-about`}
                  className="text-[0.8125rem] text-muted-foreground"
                >
                  {choices[value].description}
                </span>
              </span>
            </label>
          ))}
        </RadioGroup>
      </section>
    </AdminPage>
  )
}
