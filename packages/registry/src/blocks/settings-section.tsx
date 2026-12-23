import type { ReactNode } from "react"
export function SettingsSection({
  title,
  children,
}: {
  title: string
  children: ReactNode
}) {
  return (
    <fieldset className="grid min-w-0 gap-space-medium rounded-lg border p-space-large">
      <legend className="px-space-small font-medium">{title}</legend>
      {children}
    </fieldset>
  )
}
