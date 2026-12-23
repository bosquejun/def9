"use client"

import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import { Link01Icon, Tick02Icon } from "@hugeicons/core-free-icons"
import { buttonVariants } from "fumadocs-ui/components/ui/button"
import { useCopyButton } from "fumadocs-ui/utils/use-copy-button"
import type { ComponentProps } from "react"

/**
 * A heading that links to itself, with a button to copy that link. Fumadocs'
 * own puts the button's name in the heading's text, so search engines read
 * every one as "Options Copy Anchor Link". This one looks the same.
 */
export function Heading({
  as: Level,
  id,
  className,
  children,
  ...props
}: ComponentProps<"h2"> & { as: "h2" | "h3" | "h4" }) {
  const [copied, copy] = useCopyButton(() => {
    const url = new URL(window.location.href)
    url.hash = id ?? ""
    return navigator.clipboard.writeText(url.href)
  })
  if (!id)
    return (
      <Level className={className} {...props}>
        {children}
      </Level>
    )
  return (
    <Level
      id={id}
      className={cn(
        "group/heading flex scroll-m-28 flex-row items-center gap-space-xsmall",
        className
      )}
      {...props}
    >
      <a data-card="" href={`#${id}`}>
        {children}
      </a>
      <button
        type="button"
        aria-label="Copy the link to this section"
        aria-live="polite"
        onClick={copy}
        className={cn(
          buttonVariants({ variant: "ghost", size: "icon-xs" }),
          "not-prose text-fd-muted-foreground shrink-0 opacity-0 transition-opacity group-hover/heading:opacity-100 focus-visible:opacity-100"
        )}
      >
        <Icon icon={copied ? Tick02Icon : Link01Icon} />
        {copied && <span className="sr-only">Copied</span>}
      </button>
    </Level>
  )
}
