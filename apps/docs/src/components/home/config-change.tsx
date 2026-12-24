import type { ReactNode } from "react"

import { cn } from "@def9/ui/lib/utils"

import { configChange, configFile } from "@/lib/app-config"

/**
 * The last command and the lines it writes to the app's config, or replaces in
 * it. `children` is the footer, on what the app has now.
 */
export function ConfigChange({
  added,
  children,
}: {
  added: readonly string[]
  children: ReactNode
}) {
  const last = added.at(-1)

  return (
    <div className="installer-config min-w-0 overflow-hidden rounded-lg border bg-card">
      <p className="border-b bg-surface-inset px-space-medium py-space-medium font-mono text-[0.8125rem] text-foreground">
        <span aria-hidden className="text-blueprint-hover">
          ${" "}
        </span>
        {last ? "npx " : "npx @"}
        <span className="text-blueprint-hover">def9</span>
        {last ? " " : "/cli "}
        <span className="text-blueprint-hover">{last ? "add" : "create"}</span>
        {` ${last ?? "my-app"}`}
      </p>
      <p className="px-space-medium pt-space-medium pb-space-small text-sm text-muted-foreground">
        {last ? "Changes" : "Writes"}{" "}
        <code className="font-mono text-[0.8125rem]">{configFile}</code>
      </p>
      <pre className="config-change pb-space-medium font-mono text-xs leading-relaxed whitespace-pre-wrap text-muted-foreground">
        {configChange(added).map(({ sign, line }) => (
          <code
            key={sign + line}
            className={cn(
              "grid grid-cols-[1.25rem_minmax(0,1fr)] px-space-medium py-space-xsmall",
              sign === "+" && "bg-blueprint-muted text-foreground"
            )}
          >
            <span className={cn(sign === "+" && "text-blueprint-hover")}>
              {sign}
            </span>
            <span>{line}</span>
          </code>
        ))}
      </pre>
      <div className="flex min-h-11 items-center justify-between gap-x-space-medium border-t px-space-medium">
        {children}
      </div>
    </div>
  )
}
