import { logoSrc, markSrc, wordmarkSrc } from "@def9/ui/lib/logo"
import { cn } from "@def9/ui/lib/utils"
import type { ComponentProps } from "react"

// The artwork is blue, and dark mode turns it white.
const artwork = "w-auto shrink-0 select-none dark:brightness-0 dark:invert"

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

/** Supply alt text when the surrounding content doesn't name the app. */
export function LogoWordmark({
  className,
  alt = "",
  ...props
}: Props & { alt?: string }) {
  return (
    <img
      src={wordmarkSrc}
      alt={alt}
      draggable={false}
      className={cn(artwork, className)}
      {...props}
    />
  )
}
