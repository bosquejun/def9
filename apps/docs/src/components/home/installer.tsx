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

/** The visitor's own module, which has a puzzle piece instead of a block. */
const yours = {
  id: "yours",
  enters: [-96, -48],
  at: [-100, 0],
  joined: [-76, 0],
  from: [-132, 0],
  to: -69,
  label: [-132, -69],
  anchor: "md:-translate-y-full",
} as const

/**
 * Where each block and its label sit, in the drawing's units. Back to front, so
 * a block in front covers the ones behind it. A leader runs from a point on the
 * block, straight up or down as on an axonometric drawing, to its label. The
 * point is on the block or its footprint wherever the block stands. A block
 * enters from its own side, along the sheet's construction lines.
 */
const places = [
  {
    id: "admin",
    enters: [96, -48],
    at: [0, -50],
    joined: [0, -38],
    from: [40, -38],
    to: -77,
    label: [40, -77],
    anchor: "md:-translate-y-full",
  },
  yours,
  {
    id: "organizations",
    enters: [96, 48],
    at: [100, 0],
    joined: [76, 0],
    from: [112, 38],
    to: 85,
    label: [72, 85],
    anchor: "",
  },
  {
    id: "auth",
    enters: [-96, 48],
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

/** Shows the puzzle piece's label and leader as the piece slides in. */
const arrives = (complete: boolean) =>
  cn(
    "transition-[opacity,visibility] duration-300",
    complete ? "delay-300" : "invisible opacity-0"
  )

const enter = ([x, y]: readonly [number, number]) =>
  ({ "--enter": `translate(${x}px, ${y}px)` }) as CSSProperties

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

/** What goes in by itself, and how long after the drawing or the last one. */
const sequence = [
  { id: "organizations", after: 1200 },
  { id: "admin", after: 1600 },
  // Once the others have closed into one app.
  { id: "yours", after: 1800 },
] as const satisfies readonly { id: Added | "yours"; after: number }[]

/**
 * The hero's drawing, its labels and the config file they edit. Once it's in
 * view the modules go in by themselves, one time, and close into one app. The
 * puzzle piece comes last. A click ends that, and pointing at a label or
 * focusing it holds it.
 */
export function Installer({ facts }: { facts: ModuleFacts }) {
  const [added, setAdded] = useState<readonly Added[]>([])
  const [aimed, aim] = useState<Place>()
  const [seen, see] = useState(false)
  const [held, hold] = useState(false)
  const [ended, end] = useState(false)
  const [touched, touch] = useState(false)
  const plate = useRef<HTMLDivElement>(null)
  const labels = useRef<HTMLUListElement>(null)

  useEffect(() => {
    if (!plate.current) return
    const still = window.matchMedia("(prefers-reduced-motion: reduce)").matches
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry?.isIntersecting) return
        observer.disconnect()
        if (still) {
          setAdded(["organizations", "admin"])
          end(true)
        } else see(true)
      },
      { threshold: still ? 0 : 0.5 }
    )
    observer.observe(plate.current)
    return () => observer.disconnect()
  }, [])

  useEffect(() => {
    const next = sequence[added.length]
    if (!seen || held || touched || ended || !next) return
    const timer = setTimeout(
      () =>
        next.id === "yours"
          ? end(true)
          : setAdded((current) => [...current, next.id]),
      next.after
    )
    return () => clearTimeout(timer)
  }, [seen, held, touched, ended, added])

  const installed = new Set<Place>(["auth", ...added])
  const joined = places.every(({ id }) => !available(id) || installed.has(id))
  const last = added.at(-1)
  // Someone who clicks before the end gets the whole drawing at once.
  const complete = ended || touched
  const operations = (["auth", ...added] as const).reduce(
    (total, id) => total + facts[id].operations,
    0
  )

  function startOver() {
    touch(true)
    setAdded([])
    // The button goes away, so focus moves to the first module to add.
    labels.current?.querySelector("button")?.focus()
  }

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
      <div ref={plate} className="installer-plate relative min-w-0">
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
            style={move(joined ? yours.joined : yours.at)}
          >
            <g
              className="plate-block"
              style={enter(yours.enters)}
              data-installed={complete}
              onPointerEnter={() => aim("yours")}
              onPointerLeave={() => aim(undefined)}
            >
              <PuzzlePlaceholder
                tone={aimed === "yours" ? "active" : "highlight"}
              />
            </g>
          </g>
          {places
            .filter(isBlock)
            .map(({ id, at, enters, joined: together }) => (
              <g
                key={id}
                className="plate-place"
                style={move(joined ? together : at)}
              >
                <g
                  className={cn(
                    "plate-block",
                    id !== "auth" && "cursor-pointer"
                  )}
                  style={enter(enters)}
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
                className={cn(
                  id === "auth"
                    ? "fill-blueprint-foreground stroke-blueprint-hover"
                    : "fill-sidebar-foreground",
                  id === "yours" &&
                    cn(
                      "fill-blueprint-hover stroke-blueprint-hover",
                      arrives(complete)
                    )
                )}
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
        <ul
          ref={labels}
          onPointerEnter={() => hold(true)}
          onPointerLeave={() => hold(false)}
          onFocus={() => hold(true)}
          onBlur={() => hold(false)}
          className="grid gap-space-small pt-space-large min-[22.5rem]:grid-cols-[1fr_10.75rem] md:contents"
        >
          {places.toReversed().map(({ id, label: [x, y], anchor }) => (
            <li
              key={id}
              className={cn(
                "flex min-w-0 md:absolute md:top-(--y) md:left-(--x)",
                anchor,
                id === "yours" && arrives(complete)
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
                    "border-dashed border-blueprint-hover bg-background max-md:w-full max-md:justify-start dark:border-blueprint-hover dark:bg-background dark:hover:bg-muted"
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
        <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-space-medium pointer-coarse:min-h-11">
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
          {complete && added.length > 0 ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={startOver}
              className="-ms-space-small"
            >
              Start over
            </Button>
          ) : null}
        </div>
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
