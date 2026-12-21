"use client"

import type { ReactNode } from "react"

import motion from "./motion.module.css"

/** CSS plays on arrival. A pointer entering the finished drawing can replay it. */
function replay(figure: SVGSVGElement) {
  const animations = figure.getAnimations({ subtree: true })
  if (animations.some((animation) => animation.playState !== "finished")) return
  for (const animation of animations) animation.play()
}

/** A drawing as wide as a block's, from `top` above the origin to `bottom` below. */
export function Figure({
  top = 38,
  bottom,
  children,
}: {
  top?: number
  bottom: number
  children: ReactNode
}) {
  return (
    <svg
      data-slot="header-drawing"
      aria-hidden
      viewBox={`-77 ${-top - 1} 154 ${top + bottom + 2}`}
      className={`${motion.figure} h-auto w-24 shrink-0 overflow-visible sm:w-40`}
      onPointerEnter={(event) => replay(event.currentTarget)}
    >
      {children}
    </svg>
  )
}
