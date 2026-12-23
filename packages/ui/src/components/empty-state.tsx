import { Folder01Icon } from "@hugeicons/core-free-icons"
import { Icon, type IconData } from "@def9/ui/components/icon"
import { BlockEdge, BlockWalls, Footprint } from "@def9/ui/components/block"
import { cn } from "@def9/ui/lib/utils"
import type { ComponentProps, ReactNode } from "react"

/** Project the missing piece from its footprint. Only installed blocks are solid. */
function EmptyDrawing({ icon = Folder01Icon }: { icon?: IconData }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="-130 -94 260 160"
      className="def9-empty-drawing h-auto w-24 max-w-[36%] shrink-0 text-blueprint group-data-[layout=page]/empty:w-80 group-data-[layout=page]/empty:max-w-full group-data-[layout=stacked]/empty:w-48 group-data-[layout=stacked]/empty:max-w-full"
      fill="none"
    >
      <g stroke="currentColor" strokeWidth="1.5" className="def9-empty-guides">
        <path
          opacity=".35"
          strokeDasharray="4 5"
          d="M-122 -23 46 61 M-46 -61 122 23 M-122 23 46 -61 M-46 61 122 -23"
        />
        <path
          opacity=".6"
          d="M-119 0h10m-5-5v10M109 0h10m-5-5v10M-5 57h10m-5-5v10"
        />
        <path
          opacity=".75"
          strokeDasharray="3 4"
          d="M-76 0v-44M76 0v-44M0 38V-6M0-38v-44"
        />
      </g>
      <Footprint className="fill-blueprint/5 stroke-blueprint/60" />
      <g className="def9-empty-plane">
        <g opacity=".6">
          <BlockWalls tone="accent" depth={9} />
        </g>
        <BlockEdge
          className="fill-blueprint-muted stroke-blueprint"
          strokeLinejoin="round"
          strokeWidth="1.5"
        />
        <BlockEdge
          pathLength={1}
          className="def9-empty-trace stroke-blueprint-hover"
          strokeWidth="2.5"
        />
        <g fill="currentColor">
          <circle cx="-76" r="3" />
          <circle cx="76" r="3" />
          <circle cy="-38" r="3" />
          <circle cy="38" r="3" />
        </g>
        <g transform="matrix(1 .5 -1 .5 0 0)" className="text-blueprint-hover">
          <Icon icon={icon} x={-17} y={-17} width={34} height={34} />
        </g>
      </g>
    </svg>
  )
}

/**
 * Use the compact row in a small place, and `stacked` for an empty section of
 * a page. `page` is for a page with nothing else on it, and fills an
 * `AdminPage`. Both draw the grid behind.
 */
export function EmptyState({
  icon,
  heading,
  layout = "inline",
  actions,
  children,
  className,
  ...props
}: ComponentProps<"div"> & {
  icon?: IconData
  heading?: ReactNode
  layout?: "inline" | "stacked" | "page"
  /** Buttons for what to do next, the main one first. */
  actions?: ReactNode
}) {
  return (
    <div
      data-slot="empty-state"
      data-layout={layout}
      className={cn(
        "group/empty flex items-center gap-space-medium py-space-small",
        layout !== "inline" &&
          "blueprint-sheet flex-col text-center [--sheet-fade:radial-gradient(ellipse_at_50%_42%,var(--foreground),transparent_72%)]",
        layout === "stacked" && "py-space-xxlarge",
        layout === "page" && "flex-auto justify-center gap-space-xlarge",
        className
      )}
      {...props}
    >
      <EmptyDrawing icon={icon} />
      <div className="grid max-w-prose min-w-0 gap-space-xsmall text-sm text-pretty wrap-anywhere text-muted-foreground">
        {heading && (
          <div className="text-base font-semibold tracking-tight text-foreground group-data-[layout=page]/empty:text-xl">
            {heading}
          </div>
        )}
        <div>{children}</div>
        {actions && (
          <div className="mt-space-medium flex flex-wrap gap-space-small text-foreground group-data-[layout=page]/empty:mt-space-xlarge group-data-[layout=page]/empty:justify-center group-data-[layout=stacked]/empty:justify-center">
            {actions}
          </div>
        )}
      </div>
    </div>
  )
}
