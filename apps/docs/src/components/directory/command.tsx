"use client"

import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Copy01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { useCopyButton } from "fumadocs-ui/utils/use-copy-button"

/** The last line of a card: what to run, as one button that copies it. */
export function Command({ command }: { command: string }) {
  const [copied, copy] = useCopyButton(() =>
    navigator.clipboard.writeText(command)
  )
  return (
    <div className="relative">
      <Button
        variant="outline"
        size="lg"
        aria-label={`Copy ${command}`}
        onClick={copy}
        // A long one wraps, so that people can read all of it.
        className="h-auto min-h-9 w-full justify-between gap-space-small px-space-medium py-space-xsmall text-left whitespace-normal pointer-coarse:h-auto pointer-coarse:min-h-11"
      >
        <code className="font-mono text-xs font-normal wrap-anywhere">
          {command}
        </code>
        <Icon
          icon={copied ? Tick02Icon : Copy01Icon}
          className="text-muted-foreground"
        />
      </Button>
      <span role="status" className="sr-only">
        {copied && "Copied"}
      </span>
    </div>
  )
}
