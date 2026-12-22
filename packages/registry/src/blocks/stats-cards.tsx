import type { ReactNode } from "react"

export function StatsCards({ values }: { values: Record<string, ReactNode> }) {
  return (
    <dl className="flex flex-wrap gap-space-medium">
      {Object.entries(values).map(([label, value]) => (
        <div
          className="min-w-32 flex-1 rounded-lg border bg-card p-space-medium"
          key={label}
        >
          <dt className="text-sm text-muted-foreground">{label}</dt>
          <dd className="text-xl font-semibold tabular-nums">{value}</dd>
        </div>
      ))}
    </dl>
  )
}
