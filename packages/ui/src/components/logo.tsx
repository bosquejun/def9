import { logoSrc, markSrc, wordmarkSrc } from "@def9/ui/lib/logo"
import { cn } from "@def9/ui/lib/utils"
import type { ComponentProps } from "react"

// The artwork is white, so light mode inverts it to black.
const artwork = "w-auto shrink-0 select-none invert dark:invert-0"

type Props = Omit<ComponentProps<"img">, "src" | "alt">

/** The logo with drafting guides. Set a height, and the width follows. */
export function Logo({ className, ...props }: Props) {
  return (
    <img
      src={logoSrc}
      alt="Def9"
      draggable={false}
      className={cn(artwork, className)}
      {...props}
    />
  )
}

/** The supplied mark, for places that already name the app. */
export function LogoMark({ className, ...props }: Props) {
  return (
    <img
      src={markSrc}
      alt=""
      draggable={false}
      className={cn(artwork, className)}
      {...props}
    />
  )
}

/**
 * The mark with the name beside it, for a link or heading that already names
 * the app. Set a height, and the width follows.
 */
export function LogoWordmark({ className, ...props }: Props) {
  return (
    <img
      src={wordmarkSrc}
      alt=""
      draggable={false}
      className={cn(artwork, className)}
      {...props}
    />
  )
}
