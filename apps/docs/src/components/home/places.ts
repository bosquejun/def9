import type { ModuleId } from "@/lib/modules"

/** The visitor's own module, which has a puzzle piece instead of a block. */
const yours = {
  id: "yours",
  enters: [-96, -48],
  at: [-100, 0],
  joined: [-76, 0],
  from: [-116, -20],
  to: -84,
} as const

/**
 * Where each block and its label sit, in the drawing's units. Four pieces close
 * into one app, so the modules here are the ones most apps start with. Back to
 * front, so a block in front covers the ones behind it. A leader runs from a
 * point on the block's top, clear of its icon, straight up or down to the middle
 * of its label. Both move with the block. Once the modules close into one app,
 * the labels line up in a row above and a row below, each the other turned half
 * around. A block
 * enters from its own side, along the sheet's construction lines.
 */
export const places = [
  {
    id: "admin",
    enters: [96, -48],
    at: [0, -50],
    joined: [0, -38],
    from: [56, -50],
    to: -96,
  },
  yours,
  {
    id: "organizations",
    enters: [96, 48],
    at: [100, 0],
    joined: [76, 0],
    from: [116, 20],
    to: 108,
  },
  {
    id: "auth",
    enters: [-96, 48],
    at: [0, 50],
    joined: [0, 38],
    from: [-56, 50],
    to: 120,
  },
] as const satisfies readonly {
  id: ModuleId | "yours"
  [key: string]: unknown
}[]

/** The visitor's own module is a puzzle piece, not a block to install. */
export type Place = (typeof places)[number]["id"]

export const available = (id: Place): id is Exclude<Place, "yours"> =>
  id !== "yours"

export const isBlock = <T extends { id: Place }>(
  place: T
): place is Extract<T, { id: ModuleId }> => available(place.id)

export const view = { x: -200, y: -112, width: 400, height: 244 }

/** How far a block travels when the modules close into one app. */
export const shift = (
  [x, y]: readonly [number, number],
  [toX, toY]: readonly [number, number]
) => [toX - x, toY - y] as const
