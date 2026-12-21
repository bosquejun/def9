/**
 * The outlines of the puzzle pieces that Def9's drawings are made of, seen
 * from above at a 2:1 angle and centered on the origin.
 */

/** A side with a tab, a socket for one, or neither. */
type Side = "tab" | "socket" | "flat"

/** Clockwise from the top corner: upper right, lower right, lower left, upper left. */
export type PieceShape = readonly [Side, Side, Side, Side]

/**
 * The piece in most drawings. Its sockets face the pieces beside it when it
 * stands at the left, and its tabs face out.
 */
export const defaultShape: PieceShape = ["socket", "socket", "tab", "tab"]

/** A point on the outline, in the drawing's units. Corners are sharp. */
export type Point = { x: number; y: number; sharp: boolean }

// Laid out flat, a piece is a square as wide as `BLOCK.width`, with round tabs on short necks.
const size = 76
const knob = { radius: 11, neck: 7 }
const reach = Math.sqrt(knob.radius ** 2 - knob.neck ** 2)
const steps = 18
const half = size / 2
const sides = [
  { from: [-half, -half], along: [1, 0] },
  { from: [half, -half], along: [0, 1] },
  { from: [half, half], along: [-1, 0] },
  { from: [-half, half], along: [0, -1] },
] as const

const round = (value: number) => Math.round(value * 100) / 100

/** From the flat square to the drawing, where a circle becomes an ellipse. */
const project = (a: number, b: number, sharp: boolean): Point => ({
  x: round(a - b),
  y: round((a + b) / 2),
  sharp,
})

/** One side of a piece, without the corner it ends on. */
function sidePoints(index: number, side: Side): Point[] {
  const { from, along } = sides[index]!
  const start = project(from[0], from[1], true)
  if (side === "flat") return [start]
  const out = side === "tab" ? 1 : -1
  const place = (forward: number, outward: number, sharp: boolean) =>
    project(
      from[0] + along[0] * (half + forward) + along[1] * outward * out,
      from[1] + along[1] * (half + forward) - along[0] * outward * out,
      sharp
    )
  const first = Math.atan2(-reach, -knob.neck) + 2 * Math.PI
  const last = Math.atan2(-reach, knob.neck)
  return [
    start,
    ...Array.from({ length: steps + 1 }, (_, step) => {
      const angle = first + ((last - first) * step) / steps
      return place(
        knob.radius * Math.cos(angle),
        reach + knob.radius * Math.sin(angle),
        step === 0 || step === steps
      )
    }),
  ]
}

export const outline = (shape: PieceShape) =>
  shape.flatMap((side, index) => sidePoints(index, side))

export const draw = (points: readonly { x: number; y: number }[], down = 0) =>
  points.map(({ x, y }, i) => `${i ? "L" : "M"}${x} ${y + down}`).join("")

/** The area between a run of points and the same run lower down. */
export const wall = (points: readonly Point[], depth: number) =>
  `${draw(points)}${draw([...points].reverse(), depth).replace("M", "L")}Z`

/** The edge around several pieces, given the sides that face out, in order. */
export const outlineAround = (
  parts: readonly {
    at: readonly [number, number]
    shape: PieceShape
    side: 0 | 1 | 2 | 3
  }[]
) =>
  `${draw(
    parts.flatMap(({ at: [dx, dy], shape, side }) =>
      sidePoints(side, shape[side]).map(({ x, y }) => ({
        x: round(x + dx),
        y: round(y + dy),
      }))
    )
  )}Z`

/** The walls that face the reader, the ones at the back first. */
export function walls(points: readonly Point[]) {
  const found: { face: "left" | "right"; points: Point[]; ends: Point[] }[] = []
  let open: (typeof found)[number] | undefined
  points.forEach((point, i) => {
    const next = points[(i + 1) % points.length]!
    if (next.x >= point.x) {
      if (open) open.ends.push(point)
      open = undefined
      return
    }
    const face = next.y > point.y ? "right" : "left"
    if (open?.face !== face || point.sharp) {
      // A round tab turns without a crease, so only a corner gets a line.
      const crease = !open || point.sharp
      if (open && crease) open.ends.push(point)
      open = { face, points: [point], ends: crease ? [point] : [] }
      found.push(open)
    }
    open.points.push(next)
  })
  const middle = (wall: (typeof found)[number]) =>
    wall.points.reduce((sum, { y }) => sum + y, 0) / wall.points.length
  return found.sort((a, b) => middle(a) - middle(b))
}
