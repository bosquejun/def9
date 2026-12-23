"use client"

import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  ArrowRight01Icon,
  MinusSignIcon,
  PlusSignIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import Link from "next/link"
import type { CSSProperties, Ref } from "react"

import {
  available,
  places,
  shift,
  view,
  type Place,
} from "@/components/home/places"
import type { ModuleFacts } from "@/lib/module-facts"
import { count } from "@/lib/modules"

import styles from "./labels.module.css"

/**
 * The drawing's labels, each at the end of its block's leader. The cell in front
 * of the name shows whether the module is in, and what a click does.
 */
export function Labels({
  ref,
  facts,
  joined,
  installed,
  labelled,
  aimed,
  aim,
  hold,
  toggle,
}: {
  ref: Ref<HTMLUListElement>
  facts: ModuleFacts
  joined: boolean
  installed: ReadonlySet<Place>
  labelled: (id: Place) => boolean
  aimed: Place | undefined
  aim: (id: Place | undefined) => void
  hold: (held: boolean) => void
  toggle: (id: Place) => void
}) {
  return (
    <ul
      ref={ref}
      onPointerEnter={() => hold(true)}
      onPointerLeave={() => hold(false)}
      onFocus={() => hold(true)}
      onBlur={() => hold(false)}
      className={styles.labels}
    >
      {places
        .toReversed()
        .map(({ id, at, joined: together, from: [x], to }) => {
          const [dx, dy] = joined ? shift(at, together) : [0, 0]
          const focus = { onFocus: () => aim(id), onBlur: () => aim(undefined) }
          const isIn = installed.has(id)
          const mark = !available(id)
            ? ArrowRight01Icon
            : !isIn
              ? PlusSignIcon
              : aimed === id && id !== "auth"
                ? MinusSignIcon
                : Tick02Icon
          const body = (
            <>
              <span className={styles.mark}>
                <Icon icon={mark} className="size-4" />
              </span>
              <span className={styles.name}>
                {available(id) ? (
                  <>
                    {id !== "auth" && (
                      <span className="sr-only">
                        {isIn ? "Remove " : "Add "}
                      </span>
                    )}
                    <span className="font-mono">{id}</span>
                    {isIn && (
                      <span className="sr-only">
                        {`, ${count(facts[id].operations, "operation")}`}
                      </span>
                    )}
                  </>
                ) : (
                  "Build your own"
                )}
              </span>
            </>
          )
          return (
            <li
              key={id}
              className={cn("plate-label", styles.place)}
              data-place={id}
              data-side={to < 0 ? "above" : "below"}
              data-shown={labelled(id)}
              style={
                {
                  "--move-x": (dx / view.width) * 100,
                  "--move-y": (dy / view.width) * 100,
                  "--x": `${((x - view.x) / view.width) * 100}%`,
                  "--y": `${((to - view.y) / view.height) * 100}%`,
                } as CSSProperties
              }
              onPointerEnter={() => aim(id)}
              onPointerLeave={() => aim(undefined)}
            >
              {id === "auth" ? (
                <span className={styles.label} data-installed>
                  {body}
                </span>
              ) : id === "yours" ? (
                <Link href="/docs/waitlist" className={styles.label} {...focus}>
                  {body}
                </Link>
              ) : (
                <Button
                  variant="outline"
                  onClick={() => toggle(id)}
                  className={styles.label}
                  data-installed={isIn || undefined}
                  {...focus}
                >
                  {body}
                </Button>
              )}
            </li>
          )
        })}
    </ul>
  )
}
