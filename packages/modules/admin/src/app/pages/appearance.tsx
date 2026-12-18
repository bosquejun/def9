import { AdminPage } from "@def9/admin-kit"
import { cn } from "@def9/ui/lib/utils"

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
  return (
    <AdminPage
      title="Appearance"
      width="narrow"
      description="How the admin looks in this browser. Other people and devices keep their own choice."
    >
      <fieldset className="grid gap-space-small">
        <legend className="mb-space-small text-sm font-medium">Theme</legend>
        {themes.map((value) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-start gap-space-medium rounded-md border px-space-large py-space-medium transition-colors duration-100 hover:bg-surface-interactive has-focus-visible:ring-2 has-focus-visible:ring-ring",
              theme === value && "border-blueprint/60 bg-blueprint-muted/40"
            )}
          >
            <input
              type="radio"
              name="theme"
              value={value}
              checked={theme === value}
              onChange={() => setTheme(value)}
              className="mt-space-xsmall accent-blueprint outline-none"
            />
            <span className="grid gap-space-xsmall">
              <span className="text-sm font-medium">
                {choices[value].label}
              </span>
              <span className="text-[0.8125rem] text-muted-foreground">
                {choices[value].description}
              </span>
            </span>
          </label>
        ))}
      </fieldset>
    </AdminPage>
  )
}
