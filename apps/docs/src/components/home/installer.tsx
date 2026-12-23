"use client"

import { Button } from "@def9/ui/components/button"
import { useEffect, useRef, useState } from "react"

import { ConfigChange } from "@/components/home/config-change"
import { Labels } from "@/components/home/labels"
import { Plate } from "@/components/home/plate"
import { available, places, type Place } from "@/components/home/places"
import type { ModuleFacts } from "@/lib/module-facts"
import { count } from "@/lib/modules"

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
        className="installer-plate relative min-w-0 max-md:my-space-xxlarge"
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
        <Labels
          ref={labels}
          facts={facts}
          joined={joined}
          installed={installed}
          labelled={labelled}
          aimed={aimed}
          aim={aim}
          hold={hold}
          toggle={toggle}
        />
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
