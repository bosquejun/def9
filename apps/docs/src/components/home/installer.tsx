"use client"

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

import { ConfigChange } from "@/components/home/config-change"
import { Plate } from "@/components/home/plate"
import {
  available,
  places,
  shift,
  view,
  type Place,
} from "@/components/home/places"
import type { ModuleFacts } from "@/lib/module-facts"
import { count, type ModuleId } from "@/lib/modules"

/** The modules the drawing has besides auth, which is in from the start. */
type Added = Exclude<Place, "auth" | "yours">

/** What goes in by itself, and how long after the drawing or the last one. */
const sequence = [
  { id: "organizations", after: 1200 },
  { id: "admin", after: 1600 },
  { id: "yours", after: 1600 },
] as const satisfies readonly { id: Added | "yours"; after: number }[]

/**
 * The hero's drawing, its labels and the config file they edit. Once it's in
 * view the modules go in by themselves, one time, and the puzzle piece last.
 * Then all four close into one app. A click ends that, and pointing at a label
 * or focusing it holds it.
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
  // Someone who clicks before the end gets the whole drawing at once.
  const complete = ended || touched
  const joined =
    complete && places.every(({ id }) => !available(id) || installed.has(id))
  // A label follows its own block in, and stays from then on.
  const labelled = (id: Place) =>
    complete || (id === "auth" ? seen : installed.has(id))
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
      <div
        ref={plate}
        className="installer-plate relative min-w-0"
        data-joined={joined}
      >
        <Plate
          joined={joined}
          complete={complete}
          installed={installed}
          labelled={labelled}
          aimed={aimed}
          aim={aim}
          toggle={toggle}
        />
        <ul
          ref={labels}
          onPointerEnter={() => hold(true)}
          onPointerLeave={() => hold(false)}
          onFocus={() => hold(true)}
          onBlur={() => hold(false)}
          className="grid gap-space-small pt-space-large min-[22.5rem]:grid-cols-[1fr_10.75rem] md:contents"
        >
          {places
            .toReversed()
            .map(({ id, at, joined: together, label: [x, y], anchor }) => {
              const [dx, dy] = joined ? shift(at, together) : [0, 0]
              return (
                <li
                  key={id}
                  className={cn(
                    "plate-label flex min-w-0 md:absolute md:top-(--y) md:left-(--x)",
                    anchor
                  )}
                  data-shown={labelled(id)}
                  style={
                    {
                      "--move-x": (dx / view.width) * 100,
                      "--move-y": (dy / view.width) * 100,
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
                          <Installed
                            id={id}
                            operations={facts[id].operations}
                          />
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
              )
            })}
        </ul>
      </div>
      <ConfigChange added={added}>
        <p
          aria-live={touched ? "polite" : "off"}
          className="text-sm text-muted-foreground"
        >
          {count(operations, "operation")} under{" "}
          <code className="font-mono text-[0.8125rem]">/api/v1</code>
        </p>
        {complete && added.length > 0 ? (
          <Button
            variant="ghost"
            size="sm"
            onClick={startOver}
            className="-me-space-small"
          >
            Start over
          </Button>
        ) : null}
      </ConfigChange>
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
