import { BlockEdge } from "@def9/ui/components/block"
import type { PieceShape } from "@def9/ui/lib/piece"
import { cn } from "@def9/ui/lib/utils"
import type { CSSProperties, ReactNode } from "react"

import motion from "./motion.module.css"

export { Figure } from "./figure.tsx"

const tones = {
  neutral: {
    edge: "stroke-input-outline",
    left: "fill-accent",
    right: "fill-surface-inset",
    top: "fill-(--gradient-elevated-start)",
  },
  accent: {
    edge: "stroke-blueprint-hover",
    left: "fill-(--blueprint-pressed)",
    right: "fill-blueprint-muted",
    top: "fill-blueprint-solid",
  },
}

type Tone = keyof typeof tones
type Point = readonly [number, number]

/** Keeps every line 1px, however large the drawing is shown. */
export const line = {
  strokeWidth: 1,
  strokeLinejoin: "round",
  vectorEffect: "non-scaling-stroke",
} as const

/** Where a point on the sheet lands in the drawing. */
export const project = (x: number, y: number): Point => [x - y, (x + y) / 2]

export function offset([x, y]: Point, after: number) {
  return {
    "--from": `translate(${x}px, ${y}px)`,
    animationDelay: `${after}ms`,
  } as CSSProperties
}

/** Keep the animated transform separate from the object's fixed projection. */
export function Slide({
  from,
  after = 0,
  children,
}: {
  from: Point
  after?: number
  children: ReactNode
}) {
  return (
    <g className={motion.slide} style={offset(from, after)}>
      {children}
    </g>
  )
}

/** A stroke that follows a block's outline, then clears. */
export function Rim({ shape, after }: { shape?: PieceShape; after: number }) {
  return (
    <BlockEdge
      shape={shape}
      pathLength={1}
      className={motion.rim}
      style={{ animationDelay: `${after}ms` }}
      {...line}
    />
  )
}

/** Moves and resizes what's inside, in the drawing's units. */
export function Place({
  at: [x, y],
  scale = 1,
  children,
}: {
  at: Point
  scale?: number
  children: ReactNode
}) {
  return <g transform={`translate(${x} ${y}) scale(${scale})`}>{children}</g>
}

/** Lays what's inside flat on the sheet, as seen from above. */
export function Flat({ children }: { children: ReactNode }) {
  return <g transform="matrix(1 .5 -1 .5 0 0)">{children}</g>
}

/**
 * A flat object with straight edges, because only a module is a puzzle piece.
 * `width` runs down to the right and `height` down to the left. Its children
 * lie on its top, with the origin in the middle.
 */
export function Slab({
  at = [0, 0],
  width,
  height,
  depth,
  tone = "neutral",
  children,
}: {
  at?: Point
  width: number
  height: number
  depth: number
  tone?: Tone
  children?: ReactNode
}) {
  const color = tones[tone]
  const [w, h] = [width / 2, height / 2]
  const left = project(-w, h).join(" ")
  const front = project(w, h).join(" ")
  const right = project(w, -h).join(" ")
  return (
    <Place at={at}>
      <g className={color.edge} {...line}>
        <path
          d={`M${left}v${depth}l${width} ${width / 2}v${-depth}Z`}
          className={color.left}
          {...line}
        />
        <path
          d={`M${front}v${depth}l${height} ${-height / 2}v${-depth}Z`}
          className={color.right}
          {...line}
        />
        <path
          d={`M${project(-w, -h).join(" ")}L${right}L${front}L${left}Z`}
          className={color.top}
          {...line}
        />
      </g>
      {children ? <Flat>{children}</Flat> : null}
    </Place>
  )
}

/** A round object. `radius` is half its width in the drawing. */
export function Disc({
  at,
  radius,
  depth,
  tone = "neutral",
}: {
  at: Point
  radius: number
  depth: number
  tone?: Tone
}) {
  const color = tones[tone]
  return (
    <Place at={at}>
      <g className={color.edge}>
        <path
          d={`M${-radius} 0v${depth}A${radius} ${radius / 2} 0 0 0 ${radius} ${depth}V0Z`}
          className={color.left}
          {...line}
        />
        <ellipse rx={radius} ry={radius / 2} className={color.top} {...line} />
      </g>
    </Place>
  )
}

/** Code lying flat on an object. */
export function Code({
  x,
  y,
  size,
  children,
}: {
  x: number
  y: number
  size: number
  children: ReactNode
}) {
  return (
    <text
      x={x}
      y={y}
      fontSize={size}
      className="fill-foreground font-mono font-medium"
    >
      {children}
    </text>
  )
}

/** A line of writing too small to read. Blue marks the one that matters. */
export function Row({
  x,
  y,
  width,
  accent,
  after,
}: {
  x: number
  y: number
  width: number
  accent?: boolean
  after?: number
}) {
  return (
    <rect
      x={x}
      y={y}
      width={width}
      height={4}
      className={cn(
        accent ? "fill-blueprint-solid" : "fill-input-outline",
        after !== undefined && motion.write
      )}
      style={after === undefined ? undefined : { animationDelay: `${after}ms` }}
    />
  )
}
