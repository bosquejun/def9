"use client"

import { buttonVariants } from "@def9/ui/components/button"
import { cn } from "@def9/ui/lib/utils"
import Link from "next/link"
import { usePathname } from "next/navigation"

/** A link in the header, which marks the page it leads to while that's open. */
export function NavLink({
  href,
  children,
}: {
  href: string
  children: string
}) {
  const current = usePathname() === href
  return (
    <Link
      href={href}
      aria-current={current ? "page" : undefined}
      className={cn(
        buttonVariants({ variant: "ghost" }),
        "text-muted-foreground aria-[current]:bg-blueprint-muted aria-[current]:font-semibold aria-[current]:text-blueprint-hover"
      )}
    >
      {children}
    </Link>
  )
}
