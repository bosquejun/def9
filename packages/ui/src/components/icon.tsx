import { HugeiconsIcon, type HugeiconsIconProps } from "@hugeicons/react"

/** An icon's drawing, such as `Home01Icon` from @hugeicons/core-free-icons. */
export type { IconSvgElement as IconData } from "@hugeicons/react"

/**
 * Draws a Hugeicons icon in the current text color. Size it with a class, as
 * `size-4`. The stroke is 2 so it holds up at 16px.
 */
function Icon({ strokeWidth = 2, ...props }: HugeiconsIconProps) {
  return (
    <HugeiconsIcon
      data-slot="icon"
      aria-hidden
      strokeWidth={strokeWidth}
      {...props}
    />
  )
}

export { Icon }
