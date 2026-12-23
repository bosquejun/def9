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
      className="def9-empty-drawing h-auto w-24 max-w-[36%] shrink-0 text-blueprint group-data-[layout=stacked]/empty:w-48 group-data-[layout=stacked]/empty:max-w-full"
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

/** Use the compact row inside a list, or stack the drawing above an empty workspace. */
export function EmptyState({
  icon,
  heading,
  layout = "inline",
  children,
  className,
  ...props
}: ComponentProps<"div"> & {
  icon?: IconData
  heading?: ReactNode
  layout?: "inline" | "stacked"
}) {
  return (
    <div
      data-slot="empty-state"
      data-layout={layout}
      className={cn(
        "group/empty flex items-center gap-space-medium py-space-small data-[layout=stacked]:flex-col data-[layout=stacked]:py-space-large data-[layout=stacked]:text-center",
        className
      )}
      {...props}
    >
      <EmptyDrawing icon={icon} />
      <div className="grid max-w-prose min-w-0 gap-space-xsmall text-sm text-pretty wrap-anywhere text-muted-foreground">
        {heading && (
          <div className="text-base font-semibold tracking-tight text-foreground">
            {heading}
          </div>
        )}
        <div>{children}</div>
      </div>
    </div>
  )
}
