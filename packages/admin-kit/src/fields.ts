import type { IconSvgElement } from "@hugeicons/react"
import type { ComponentType } from "react"
import { z } from "zod"

/** Loads a component when it is first shown, as () => import("./list.tsx"). */
export type Load<Props = {}> = () => Promise<{ default: ComponentType<Props> }>

export function load<Props = {}>() {
  return z.custom<Load<Props>>(
    (value) => typeof value === "function",
    'Expected a loader, as () => import("./page.tsx")'
  )
}

/** An icon's drawing, such as `Message01Icon` from @hugeicons/core-free-icons. */
export const iconData = z.custom<IconSvgElement>(
  (value) =>
    Array.isArray(value) &&
    value.every(
      (part) =>
        Array.isArray(part) &&
        typeof part[0] === "string" &&
        typeof part[1] === "object"
    ),
  "Expected an icon from @hugeicons/core-free-icons, such as Message01Icon"
)

export const pagePath = z
  .string()
  .regex(
    /^\/(?:(?:[a-z0-9]+(?:-[a-z0-9]+)*|\$[a-zA-Z][a-zA-Z0-9]*)(?:\/(?:[a-z0-9]+(?:-[a-z0-9]+)*|\$[a-zA-Z][a-zA-Z0-9]*))*)?$/,
    'Expected "/" or a path such as /archive or /$id'
  )
