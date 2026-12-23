"use client"

import {
  BLOCK,
  BlockEdge,
  BlockTop,
  BlockWalls,
  Footprint,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import {
  defaultShape,
  outlineAround,
  type PieceShape,
} from "@def9/ui/lib/piece"
import { cn } from "@def9/ui/lib/utils"
import type { CSSProperties } from "react"

import { Guides } from "@/components/home/guides"
import {
  isBlock,
  places,
  shift,
  view,
  type Place,
} from "@/components/home/places"
import { moduleIcons, moduleShapes } from "@/lib/modules"

const enter = ([x, y]: readonly [number, number]) =>
  ({ "--enter": `translate(${x}px, ${y}px)` }) as CSSProperties

const move = ([x, y]: readonly [number, number]) => ({
  transform: `translate(${x}px, ${y}px)`,
})

const shapes: Record<Place, PieceShape> = {
  ...moduleShapes,
  yours: defaultShape,
}

/** The hero's drawing: the modules as puzzle pieces, and room for one more. */
export function Plate({
  joined,
  complete,
  installed,
  labelled,
  aimed,
  aim,
  toggle,
}: {
  joined: boolean
  complete: boolean
  installed: ReadonlySet<Place>
  labelled: (id: Place) => boolean
  aimed: Place | undefined
  aim: (id: Place | undefined) => void
  toggle: (id: Place) => void
}) {
  const around = (id: Place, side: 0 | 1 | 2 | 3) => ({
    at: places.find((place) => place.id === id)!.joined,
    shape: shapes[id],
    side,
  })
  return (
    <svg
      aria-hidden
      viewBox={Object.values(view).join(" ")}
      className="block h-auto w-full overflow-visible"
    >
      <Guides
        offsets={joined ? [-76, 0, 0, 76] : [-88, -12, 12, 88]}
        fade={[-250, -110]}
      />
      {places.filter(isBlock).map(({ id, at, joined: together }) => (
        <g
          key={id}
          style={move(joined ? together : at)}
          className={cn("plate-place", id !== "auth" && "cursor-pointer")}
          onClick={() => toggle(id)}
          onPointerEnter={() => aim(id)}
          onPointerLeave={() => aim(undefined)}
        >
          <Footprint
            shape={shapes[id]}
            transform={`translate(0 ${BLOCK.depth})`}
            className={cn(
              "transition-colors duration-100",
              aimed === id &&
                !installed.has(id) &&
                "fill-blueprint-muted stroke-blueprint-hover"
            )}
          />
        </g>
      ))}
      {/* A tab sits inside its neighbor, so all the walls go under the tops. */}
      {(["walls", "top"] as const).map((part) =>
        places.map(({ id, at, enters, joined: together }) => (
          <g
            key={`${part}-${id}`}
            className="plate-place"
            style={move(joined ? together : at)}
          >
            <g
              className={cn(
                "plate-block",
                id !== "auth" && id !== "yours" && "cursor-pointer"
              )}
              style={enter(enters)}
              data-installed={id === "yours" ? complete : installed.has(id)}
              data-first={id === "auth" || undefined}
              onClick={() => toggle(id)}
              onPointerEnter={() => id === "yours" && aim(id)}
              onPointerLeave={() => id === "yours" && aim(undefined)}
            >
              {id === "yours" ? (
                <PuzzlePlaceholder
                  part={part}
                  tone={aimed === id ? "active" : "highlight"}
                />
              ) : part === "walls" ? (
                <BlockWalls
                  shape={shapes[id]}
                  tone={id === "auth" ? "accent" : "neutral"}
                />
              ) : (
                <BlockTop
                  shape={shapes[id]}
                  icon={moduleIcons[id]}
                  tone={id === "auth" ? "accent" : "neutral"}
                />
              )}
              {part === "top" ? (
                <BlockEdge
                  shape={shapes[id]}
                  className="plate-rim fill-none stroke-blueprint-hover"
                  strokeDasharray="1 1"
                  strokeWidth={1.2}
                  pathLength={1}
                />
              ) : null}
            </g>
          </g>
        ))
      )}
      <path
        // Around all four, the puzzle piece's tabs included.
        d={outlineAround([
          around("admin", 3),
          around("admin", 0),
          around("organizations", 0),
          around("organizations", 1),
          around("auth", 1),
          around("auth", 2),
          around("yours", 2),
          around("yours", 3),
        ])}
        pathLength={1}
        className="plate-outline fill-none stroke-blueprint-hover"
      />
      <g className="stroke-sidebar-foreground" strokeWidth={1}>
        {places.map(({ id, at, joined: together, from: [x, y], to }) => (
          <g
            key={id}
            data-shown={labelled(id)}
            style={move(joined ? shift(at, together) : [0, 0])}
            className={cn(
              "plate-place plate-leader",
              id === "auth"
                ? "fill-blueprint-foreground stroke-blueprint-hover"
                : "fill-sidebar-foreground",
              id === "yours" && "fill-blueprint-hover stroke-blueprint-hover"
            )}
          >
            <path
              d={`M${x} ${y}V${to}`}
              style={{ transformOrigin: `${x}px ${y}px` }}
              vectorEffect="non-scaling-stroke"
            />
            {id === "auth" && (
              // White as far as the edge of its blue block, to stand out on it.
              <path
                d={`M${x} ${y}V${y + 47}`}
                className="stroke-blueprint-foreground"
                style={{ transformOrigin: `${x}px ${y}px` }}
                vectorEffect="non-scaling-stroke"
              />
            )}
            <circle cx={x} cy={y} r={1.6} stroke="none" />
          </g>
        ))}
      </g>
    </svg>
  )
}
