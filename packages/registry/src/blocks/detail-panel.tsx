import type { ReactNode } from "react"
export function DetailPanel({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className="grid gap-space-small rounded-lg bg-muted p-space-medium">
      {Object.entries(values).map(([label, value]) => (
        <div
          className="flex flex-wrap justify-between gap-space-medium"
          key={label}
        >
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="wrap-anywhere">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
