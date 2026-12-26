import { Icon } from "@def9/ui/components/icon"
import {
  BLOCK,
  Block,
  BlockDrawing,
  BlockEdge,
  BlockTop,
  BlockWalls,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { defaultShape, type PieceShape } from "@def9/ui/lib/piece"

import { Flat, Place, Slab, Slide } from "@/components/header-drawing/parts"
import { directoryPackage } from "@/lib/directory"
import { isModuleId, moduleShapes, packageIcons } from "@/lib/modules"

/** One height for every card, as tall as the name and the package beside it. */
const size = "h-11 w-auto"

/** Each package has its own icon, if any. Def9's modules keep their shape too. */
const looks = (id: string) => ({
  icon: directoryPackage(id)?.icon,
  shape: isModuleId(id) ? moduleShapes[id] : defaultShape,
})

type Look = {
  /** Blue where one drawing is what the page is about. */
  tone?: "neutral" | "accent"
  className?: string
}

const joins = { tab: "socket", socket: "tab", flat: "flat" } as const

/** A module's own block. */
export function ModuleDrawing({
  id,
  tone,
  className = size,
}: Look & { id: string }) {
  return (
    <BlockDrawing className={className}>
      <Block {...looks(id)} tone={tone} />
    </BlockDrawing>
  )
}

/** An adapter has straight edges, because only a module is a puzzle piece. */
export function AdapterDrawing({
  id,
  tone,
  className = size,
}: Look & { id: string }) {
  const icon = directoryPackage(id)?.icon
  return (
    <BlockDrawing className={className}>
      <Slab
        width={BLOCK.width}
        height={BLOCK.width}
        depth={BLOCK.depth}
        tone={tone}
      />
      {icon && (
        <Flat>
          <Icon
            icon={icon}
            x={-16}
            y={-16}
            width={32}
            height={32}
            className={
              tone === "accent"
                ? "text-blueprint-foreground"
                : "text-sidebar-foreground"
            }
          />
        </Flat>
      )}
    </BlockDrawing>
  )
}

/** The module an extension adds to, with a piece that fits its open side. */
export function ExtensionDrawing({
  id,
  addsTo,
  tone,
  className = size,
}: Look & { id: string; addsTo: string }) {
  const { icon, shape } = looks(addsTo)
  const piece: PieceShape = ["socket", "socket", "tab", joins[shape[1]]]
  return (
    <svg aria-hidden viewBox="-115 -58 230 140" className={className}>
      <Place at={[-38, -19]}>
        <BlockWalls shape={shape} />
      </Place>
      <Place at={[38, 19]}>
        <BlockWalls shape={piece} tone={tone} />
      </Place>
      <Place at={[-38, -19]}>
        <BlockTop shape={shape} icon={icon} />
      </Place>
      <Place at={[38, 19]}>
        <BlockTop shape={piece} tone={tone} icon={looks(id).icon} />
      </Place>
    </svg>
  )
}

/** Laid out as on the landing page, with an extension on the outer side. */
const joined = [
  { id: "admin", at: [0, -38], shape: moduleShapes.admin },
  { id: "organizations", at: [76, 0], shape: moduleShapes.organizations },
  { id: "auth", at: [0, 38], shape: moduleShapes.auth },
  {
    id: "plan-limits",
    at: [152, 38],
    shape: ["socket", "socket", "tab", "socket"],
    extends: true,
  },
] as const

/** Three modules that make an app, and an extension that slides onto one. */
export function OpeningDrawing({ className }: { className: string }) {
  return (
    <svg aria-hidden viewBox="-80 -80 312 184" className={className}>
      {/* A tab sits inside its neighbor, so all the walls go under the tops. */}
      {(["walls", "top"] as const).map((part) =>
        joined.map(({ id, at, shape, ...piece }) => {
          const extension = "extends" in piece
          const tone = extension ? "accent" : "neutral"
          const drawn =
            part === "walls" ? (
              <BlockWalls shape={shape} tone={tone} />
            ) : (
              <BlockTop shape={shape} tone={tone} icon={packageIcons[id]} />
            )
          return (
            <Place key={part + id} at={at}>
              {extension ? (
                <Slide from={[44, 22]} after={300}>
                  {drawn}
                </Slide>
              ) : (
                drawn
              )}
            </Place>
          )
        })
      )}
    </svg>
  )
}

/** Where the pieces around the middle one are, as far as the drawing shows. */
const around = [-4, -3, -2, -1, 0, 1, 2, 3, 4].flatMap((column) =>
  [-3, -2, -1, 0, 1, 2, 3]
    .filter((row) => (column + row) % 2 === 0 && (column || row))
    .map((row) => ({ x: column * BLOCK.width, y: row * BLOCK.height }))
)

/**
 * Room for a module of the reader's own: the one piece that's missing among the
 * others. It fills the element around it, and fades out at the top.
 */
export function PlaceDrawing() {
  return (
    <svg
      aria-hidden
      viewBox="-285 -95 570 190"
      preserveAspectRatio="xMidYMid slice"
      className="pointer-events-none absolute inset-0 size-full mask-t-from-55%"
    >
      <defs>
        <BlockEdge
          id="directory-piece"
          strokeWidth={1}
          strokeLinejoin="round"
          vectorEffect="non-scaling-stroke"
        />
      </defs>
      <g className="fill-card stroke-border opacity-80">
        {around.map(({ x, y }) => (
          <use key={`${x} ${y}`} href="#directory-piece" x={x} y={y} />
        ))}
      </g>
      <PuzzlePlaceholder tone="highlight" part="top" />
    </svg>
  )
}
