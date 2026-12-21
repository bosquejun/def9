"use client"

import {
  Block,
  BLOCK,
  Footprint,
  PuzzlePlaceholder,
} from "@def9/ui/components/block"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  MinusSignIcon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import Link from "next/link"
import { useEffect, useRef, useState, type CSSProperties } from "react"

import { Guides } from "@/components/home/guides"
import { configImports } from "@/lib/app-config"
import type { ModuleFacts } from "@/lib/module-facts"
import { count, moduleIcons, type ModuleId } from "@/lib/modules"

/**
 * Where each block and its label sit, in the drawing's units. Back to front, so
 * a block in front covers the ones behind it. A leader runs from a point on the
 * block, straight up or down as on an axonometric drawing, to its label. The
 * point is on the block or its footprint wherever the block stands.
 */
const places = [
  {
    id: "admin",
    at: [0, -50],
    joined: [0, -38],
    from: [40, -38],
    to: -77,
    label: [40, -77],
    anchor: "md:-translate-y-full",
  },
  {
    id: "yours",
    at: [-100, 0],
    joined: [-76, 0],
    from: [-132, 0],
    to: -69,
    label: [-132, -69],
    anchor: "md:-translate-y-full",
  },
  {
    id: "organizations",
    at: [100, 0],
    joined: [76, 0],
    from: [112, 38],
    to: 85,
    label: [72, 85],
    anchor: "",
  },
  {
    id: "auth",
    at: [0, 50],
    joined: [0, 38],
    from: [-50, 69],
    to: 109,
    label: [-46, 109],
    anchor: "md:-translate-x-full",
  },
] as const satisfies readonly {
  id: ModuleId | "yours"
  [key: string]: unknown
}[]

/** The visitor's own module is a puzzle piece, not a block to install. */
type Place = (typeof places)[number]["id"]

const available = (id: Place): id is ModuleId => id !== "yours"

type Added = Exclude<ModuleId, "auth">

const isBlock = <T extends { id: Place }>(
  place: T
): place is Extract<T, { id: ModuleId }> => available(place.id)

const view = { x: -200, y: -112, width: 400, height: 244 }

const move = ([x, y]: readonly [number, number]) => ({
  transform: `translate(${x}px, ${y}px)`,
})

/** `src/def9.config.ts`, set straight on the sheet. New lines light up. */
function Config({ added }: { added: readonly Added[] }) {
  return (
    <pre className="font-mono text-[0.8125rem] leading-relaxed whitespace-pre-wrap text-muted-foreground">
      <code>
        {configImports(added).map(({ binding, from }, index) => (
          <span
            key={from}
            className={cn("block", index < added.length && "config-new")}
          >
            import <b>{binding}</b> from <b>&quot;{from}&quot;</b>
          </span>
        ))}
        {"\n"}export default <b>defineConfig</b>
        {"({\n"}
        {"  framework: "}
        <b>fastify</b>
        {"(),\n  database: "}
        <b>sqlite</b>
        {"(),"}
        <span className="config-modules block">
          {"  modules: ["}
          {["auth", ...added].map((id, index) => (
            <span key={id} className={index ? "config-new" : undefined}>
              {index ? ", " : null}
              <b>{id}</b>()
            </span>
          ))}
          {"],"}
        </span>
        {"})"}
      </code>
    </pre>
  )
}

/**
 * The hero's drawing, its labels and the config file they edit. Organizations
 * goes in once by itself, to show what the buttons do.
 */
export function Installer({ facts }: { facts: ModuleFacts }) {
  const [added, setAdded] = useState<readonly Added[]>([])
  const [aimed, aim] = useState<Place>()
  const [touched, touch] = useState(false)
  const played = useRef(false)

  useEffect(() => {
    if (touched || played.current) return
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const timer = setTimeout(() => {
      played.current = true
      setAdded(["organizations"])
    }, 1200)
    return () => clearTimeout(timer)
  }, [touched])

  const installed = new Set<Place>(["auth", ...added])
  const joined = places.every(({ id }) => !available(id) || installed.has(id))
  const last = added.at(-1)
  const operations = (["auth", ...added] as const).reduce(
    (total, id) => total + facts[id].operations,
    0
  )

  function toggle(id: Place) {
    if (id === "auth" || id === "yours") return
    touch(true)
    // Shows the tick or plus until the pointer comes back.
    aim(undefined)
    setAdded((current) =>
      current.includes(id)
        ? current.filter((other) => other !== id)
        : [...current, id]
    )
  }

  return (
    <>
      <div className="installer-plate relative min-w-0">
        <svg
          aria-hidden
          viewBox={Object.values(view).join(" ")}
          className="block h-auto w-full overflow-visible"
          data-joined={joined}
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
          <g
            className="plate-place"
            style={move(joined ? [-76, 0] : [-100, 0])}
          >
            <g
              onPointerEnter={() => aim("yours")}
              onPointerLeave={() => aim(undefined)}
            >
              <PuzzlePlaceholder
                className={cn(
                  "transition-colors duration-100",
                  aimed === "yours" && "stroke-blueprint-hover"
                )}
              />
            </g>
          </g>
          {places.filter(isBlock).map(({ id, at, joined: together }) => (
            <g
              key={id}
              className="plate-place"
              style={move(joined ? together : at)}
            >
              <g
                className={cn("plate-block", id !== "auth" && "cursor-pointer")}
                data-installed={installed.has(id)}
                data-first={id === "auth" || undefined}
                onClick={() => toggle(id)}
              >
                <Block
                  icon={moduleIcons[id]}
                  tone={id === "auth" ? "accent" : "neutral"}
                />
                <Footprint
                  className="plate-rim fill-none stroke-blueprint-hover"
                  strokeDasharray="1 1"
                  strokeWidth={1.2}
                  pathLength={1}
                  vectorEffect="none"
                />
              </g>
            </g>
          ))}
          <path
            d="M-76 -38L0 -76L152 0L0 76L-76 38L0 0Z"
            pathLength={1}
            className="plate-outline fill-none stroke-blueprint-hover"
          />
          <g
            className="hidden stroke-sidebar-foreground md:block"
            strokeWidth={1}
          >
            {places.map(({ id, from: [x, y], to }) => (
              <g
                key={id}
                className={
                  id === "auth"
                    ? "fill-blueprint-foreground stroke-blueprint-hover"
                    : "fill-sidebar-foreground"
                }
              >
                <path
                  d={`M${x} ${y}V${to}`}
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx={x} cy={y} r={1.6} stroke="none" />
              </g>
            ))}
          </g>
        </svg>
        <ul className="grid gap-space-small pt-space-large min-[22.5rem]:grid-cols-[1fr_10.75rem] md:contents">
          {places.toReversed().map(({ id, label: [x, y], anchor }) => (
            <li
              key={id}
              className={cn(
                "flex min-w-0 md:absolute md:top-(--y) md:left-(--x)",
                anchor
              )}
              style={
                {
                  "--x": `${((x - view.x) / view.width) * 100}%`,
                  "--y": `${((y - view.y) / view.height) * 100}%`,
                } as CSSProperties
              }
              onPointerEnter={() => aim(id)}
              onPointerLeave={() => aim(undefined)}
            >
              {id === "auth" ? (
                <span className="flex h-8 items-center gap-space-small px-space-medium text-[0.8125rem] pointer-coarse:h-11">
                  <Icon
                    icon={Tick02Icon}
                    className="size-4 text-blueprint-hover"
                  />
                  <Installed id={id} operations={facts[id].operations} />
                </span>
              ) : id === "yours" ? (
                <Link
                  href="/docs/waitlist"
                  onFocus={() => aim(id)}
                  onBlur={() => aim(undefined)}
                  className={cn(
                    buttonVariants({ variant: "outline" }),
                    "border-dashed bg-background max-md:w-full max-md:justify-start dark:bg-background dark:hover:bg-muted"
                  )}
                >
                  Build your own
                </Link>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => toggle(id)}
                  onFocus={() => aim(id)}
                  onBlur={() => aim(undefined)}
                  className="bg-background max-md:w-full max-md:justify-start dark:bg-background dark:hover:bg-muted"
                >
                  {installed.has(id) ? (
                    <>
                      <Icon
                        icon={aimed === id ? MinusSignIcon : Tick02Icon}
                        data-icon="inline-start"
                        className="text-blueprint-hover"
                      />
                      <span className="sr-only">Remove</span>
                      <Installed id={id} operations={facts[id].operations} />
                    </>
                  ) : (
                    <>
                      <Icon icon={PlusSignIcon} data-icon="inline-start" />
                      <span>
                        Add <span className="font-mono">{id}</span>
                      </span>
                    </>
                  )}
                </Button>
              )}
            </li>
          ))}
        </ul>
      </div>
      <div className="installer-config grid min-w-0 content-start gap-space-medium lg:content-end">
        <p className="font-mono text-[0.8125rem] text-foreground">
          <span aria-hidden className="text-muted-foreground">
            ${" "}
          </span>
          {last ? `npx def9 add ${last}` : "npx @def9/cli create my-app"}
        </p>
        <Config added={added} />
        <p
          aria-live={touched ? "polite" : "off"}
          className="text-sm text-muted-foreground"
        >
          {count(operations, "operation")} under{" "}
          <code className="font-mono text-[0.8125rem]">/api/v1</code>
          {installed.has("admin") ? (
            <>
              , and an admin at{" "}
              <code className="font-mono text-[0.8125rem]">/admin</code>
            </>
          ) : null}
          .
        </p>
      </div>
    </>
  )
}

/** An installed module's label, with what it brings where there's room. */
function Installed({ id, operations }: { id: ModuleId; operations: number }) {
  return (
    <>
      <span className="font-mono">{id}</span>
      <span className="font-normal whitespace-nowrap text-muted-foreground max-xl:sr-only">
        {count(operations, "operation")}
      </span>
    </>
  )
}
