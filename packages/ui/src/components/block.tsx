import { Icon, type IconData } from "@def9/ui/components/icon"
import {
  defaultShape,
  draw,
  outline,
  wall,
  walls,
  type PieceShape,
} from "@def9/ui/lib/piece"
import { cn } from "@def9/ui/lib/utils"
import type { ComponentProps, ReactNode } from "react"

/** Half the width and height of a block's top, in the drawing's own units. */
export const BLOCK = { width: 76, height: 38, depth: 24 } as const

const { width, height } = BLOCK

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

type Drawn = {
  shape?: PieceShape
  tone?: keyof typeof tones
}

/** Each wall covers what's behind it, so only the edges in view show. */
function Walls({
  shape,
  depth,
  fill,
  ridge,
}: {
  shape: PieceShape
  depth: number
  fill: { left: string; right: string }
  /** The line near the bottom of an installed block. */
  ridge?: boolean
}) {
  return walls(outline(shape)).map(({ face, points, ends }, index) => (
    <g key={index}>
      <path d={wall(points, depth)} className={fill[face]} stroke="none" />
      <path d={draw(points, depth)} fill="none" {...line} />
      {ridge ? (
        <path
          d={draw(points, depth * 0.75)}
          fill="none"
          opacity={0.48}
          {...line}
        />
      ) : null}
      <path
        d={ends.map(({ x, y }) => `M${x} ${y}v${depth}`).join("")}
        {...line}
      />
    </g>
  ))
}

/**
 * The walls of a block. Where blocks meet, draw all their walls before any
 * top, since a tab sits inside its neighbor.
 */
export function BlockWalls({
  shape = defaultShape,
  tone = "neutral",
  depth = BLOCK.depth,
}: Drawn & { depth?: number }) {
  return (
    <g className={tones[tone].edge}>
      <Walls shape={shape} depth={depth} fill={tones[tone]} ridge />
    </g>
  )
}

/** The top of a block, with the module's icon lying flat on it. */
export function BlockTop({
  shape = defaultShape,
  tone = "neutral",
  icon,
}: Drawn & { icon?: IconData }) {
  const color = tones[tone]
  return (
    <>
      <BlockEdge
        shape={shape}
        className={cn(color.edge, color.top)}
        {...line}
      />
      {icon ? (
        <g transform="matrix(1 .5 -1 .5 0 0)" className={color.ink}>
          <Icon icon={icon} x={-16} y={-16} width={32} height={32} />
        </g>
      ) : null}
    </>
  )
}

/** The outline of a block's top. */
export function BlockEdge({
  shape = defaultShape,
  ...props
}: Omit<ComponentProps<"path">, "d"> & { shape?: PieceShape }) {
  return <path d={`${draw(outline(shape))}Z`} {...props} />
}

/**
 * An installed module, for use inside an `<svg>`: a puzzle piece whose top is
 * centered on the origin. Blue marks the one block a drawing is about.
 */
export function Block({
  depth,
  icon,
  ...drawn
}: Drawn & { icon?: IconData; depth?: number }) {
  return (
    <>
      <BlockWalls depth={depth} {...drawn} />
      <BlockTop icon={icon} {...drawn} />
    </>
  )
}

/** Where a module would go, for use inside an `<svg>`. Dashed means not there. */
export function Footprint({
  className,
  ...props
}: ComponentProps<typeof BlockEdge>) {
  return (
    <BlockEdge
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

const hidden = { left: "fill-background", right: "fill-background" }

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
  part,
  depth = BLOCK.depth,
}: {
  tone?: keyof typeof pieceTones
  depth?: number
  /** Draws only the walls or the top, for a piece that others fit into. */
  part?: "walls" | "top"
}) {
  const color = pieceTones[tone]
  return (
    <g className={color.edge} strokeDasharray="3 4">
      {part === "top" ? null : (
        <Walls shape={defaultShape} depth={depth} fill={hidden} />
      )}
      {part === "walls" ? null : (
        <>
          <BlockEdge className="fill-background" stroke="none" />
          <BlockEdge
            className={cn("transition-colors duration-100", color.top)}
            {...line}
          />
        </>
      )}
    </g>
  )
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
