import { Icon, type IconData } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import type { ComponentProps, ReactNode } from "react"

/** Half the width and height of a block's top, in the drawing's own units. */
export const BLOCK = { width: 76, height: 38, depth: 24 } as const

const { width, height } = BLOCK
const top = `M${-width} 0L0 ${-height}L${width} 0L0 ${height}Z`

const tones = {
  neutral: {
    edge: "stroke-input-outline",
    left: "fill-accent",
    right: "fill-surface-inset",
    top: "fill-(--gradient-elevated-start)",
    ink: "text-sidebar-foreground",
  },
  accent: {
    edge: "stroke-blueprint-hover",
    left: "fill-(--blueprint-pressed)",
    right: "fill-blueprint-muted",
    top: "fill-blueprint-solid",
    ink: "text-blueprint-foreground",
  },
}

/** Keeps every line 1px, however large the drawing is shown. */
const line = {
  strokeWidth: 1,
  strokeLinejoin: "round",
  vectorEffect: "non-scaling-stroke",
} as const

/**
 * An installed module, for use inside an `<svg>`. Its top is centered on the
 * origin. Blue marks the one block a drawing is about.
 */
export function Block({
  icon,
  tone = "neutral",
  depth = BLOCK.depth,
}: {
  icon?: IconData
  tone?: keyof typeof tones
  depth?: number
}) {
  const color = tones[tone]
  const side = (x: number, y: number) =>
    `M${x} ${y}L0 ${y + height}V${height + depth}L${x} ${depth}Z`
  return (
    <>
      <g className={color.edge} {...line}>
        <path d={side(-width, 0)} className={color.left} {...line} />
        <path d={side(width, 0)} className={color.right} {...line} />
        <path d={top} className={color.top} {...line} />
        <path
          d={`M${-width} ${depth * 0.75}L0 ${height + depth * 0.75}L${width} ${depth * 0.75}`}
          className="fill-none"
          opacity={0.48}
          {...line}
        />
      </g>
      {icon ? (
        // Lays the icon flat on the block's top.
        <g transform="matrix(1 .5 -1 .5 0 0)" className={color.ink}>
          <Icon icon={icon} x={-16} y={-16} width={32} height={32} />
        </g>
      ) : null}
    </>
  )
}

/** Where a module would go, for use inside an `<svg>`. Dashed means not there. */
export function Footprint({ className, ...props }: ComponentProps<"path">) {
  return (
    <path
      d={top}
      strokeDasharray="3 4"
      className={cn(
        "fill-blueprint-muted/30 stroke-sidebar-foreground",
        className
      )}
      {...line}
      {...props}
    />
  )
}

// A jigsaw piece as wide as a block's top. Its sockets face the blocks behind
// and beside it when it stands at the left of a drawing. A circle lying flat
// on the sheet is an ellipse here.
const knob = "A15.556 7.778 0 1"
const front = `L45 15.5${knob} 0 31 22.5L0 38L-31 22.5${knob} 1 -45 15.5L-76 0`
const piece = `M0 -38L31 -22.5${knob} 0 45 -15.5L76 0${front}L-45 -15.5${knob} 1 -31 -22.5Z`
const layers = Array.from({ length: BLOCK.depth }, (_, y) => BLOCK.depth - y)

const pieceTones = {
  neutral: {
    edge: "stroke-sidebar-foreground",
    top: "fill-blueprint-muted/40",
  },
  highlight: { edge: "stroke-blueprint-hover", top: "fill-blueprint-muted" },
  active: { edge: "stroke-blueprint-hover", top: "fill-blueprint-solid/40" },
}

/**
 * Room for a module of the reader's own, for use inside an `<svg>`. Highlight
 * it where the drawing invites them to build one.
 */
export function PuzzlePlaceholder({
  tone = "neutral",
}: {
  tone?: keyof typeof pieceTones
}) {
  const color = pieceTones[tone]
  const { depth } = BLOCK
  return (
    <g className={cn("fill-background", color.edge)}>
      {/* Stacked, they hide what is behind the piece. */}
      <g stroke="none">
        {layers.map((y) => (
          <path key={y} d={piece} transform={`translate(0 ${y})`} />
        ))}
      </g>
      <g strokeDasharray="3 4">
        <g transform={`translate(0 ${depth})`}>
          <path d={`M76 0${front}`} className="fill-none" {...line} />
        </g>
        <path
          d={`M${-width} 0v${depth}M-62 23.2v${depth}M-62 -23.2v${depth}M0 ${height}v${depth}`}
          {...line}
        />
        <path d={piece} stroke="none" />
        <path
          d={piece}
          className={cn("transition-colors duration-100", color.top)}
          {...line}
        />
      </g>
    </g>
  )
}

/** The edge of a puzzle piece's top, for use inside an `<svg>`. */
export function PuzzleRim(props: Omit<ComponentProps<"path">, "d">) {
  return <path d={piece} fill="none" {...props} />
}

/** One block or footprint by itself. Set a width, and the height follows. */
export function BlockDrawing({
  className,
  children,
  depth = BLOCK.depth,
}: {
  className?: string
  children: ReactNode
  depth?: number
}) {
  return (
    <svg
      aria-hidden
      viewBox={`${-width - 1} ${-height - 1} ${2 * width + 2} ${2 * height + depth + 2}`}
      className={cn("h-auto shrink-0 overflow-visible", className)}
    >
      {children}
    </svg>
  )
}
