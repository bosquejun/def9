"use client"

import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@def9/ui/components/tooltip"
import { CodeIcon, NpmIcon } from "@hugeicons/core-free-icons"
import Link from "fumadocs-core/link"

const icons = { code: CodeIcon, npm: NpmIcon }

/** A link drawn as only an icon, which a tooltip and screen readers name. */
export function IconLink({
  icon,
  href,
  label,
}: {
  icon: keyof typeof icons
  href: string
  label: string
}) {
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Link
            href={href}
            aria-label={label}
            className={buttonVariants({ variant: "ghost", size: "icon-lg" })}
          />
        }
      >
        <Icon icon={icons[icon]} className="size-5" />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
