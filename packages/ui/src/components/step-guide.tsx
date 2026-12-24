import {
  Alert02Icon,
  ArrowLeft01Icon,
  ArrowRight01Icon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { useId, useState, type ReactNode } from "react"

import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"

export type GuideStep = {
  /** Names the step in `value` and `onValueChange`. */
  value: string
  title: string
  /** Where the step stands, in a word or two, such as "To do". */
  status: ReactNode
  /** How the step's marker looks. Say the same in `status`. */
  state?: "idle" | "current" | "done" | "problem"
  content: ReactNode
}

/**
 * Steps to follow in order, with one of them open. People can open any step,
 * or go through them with Back and Next. Pass
 * `value` with `onValueChange` to keep the open step yourself.
 */
function StepGuide({
  label,
  steps,
  value,
  defaultValue = steps[0]?.value,
  onValueChange,
  className,
}: {
  /** What the steps lead to, for screen readers, such as "Connection". */
  label: string
  steps: GuideStep[]
  /** The open step. Leave it out and the guide keeps its own. */
  value?: string
  defaultValue?: string
  onValueChange?: (value: string) => void
  className?: string
}) {
  const panel = useId()
  const [chosen, choose] = useState(defaultValue)
  const open = value ?? chosen
  const index = Math.max(
    steps.findIndex((step) => step.value === open),
    0
  )
  const step = steps[index]
  if (!step) return null
  const go = (next: string) => {
    choose(next)
    onValueChange?.(next)
  }
  const previous = steps[index - 1]
  const next = steps[index + 1]
  return (
    <div
      role="group"
      aria-label={label}
      data-slot="step-guide"
      className={cn(
        "@container/step-guide w-full overflow-hidden rounded-md border",
        className
      )}
    >
      <ol className="grid grid-cols-2 border-b @2xl/step-guide:auto-cols-fr @2xl/step-guide:grid-flow-col @2xl/step-guide:grid-cols-none">
        {steps.map((item, position) => (
          <li
            key={item.value}
            // An odd last step fills its row on a narrow page.
            className="grid last:odd:col-span-2 @2xl/step-guide:last:odd:col-span-1"
          >
            <Button
              variant="ghost"
              aria-controls={panel}
              aria-current={item === step ? "step" : undefined}
              className={cn(
                "h-auto justify-start gap-space-small rounded-none px-space-medium py-space-medium text-left focus-visible:ring-inset pointer-coarse:h-auto",
                item === step && "bg-blueprint-muted/40"
              )}
              onClick={() => go(item.value)}
            >
              <Marker state={item.state} number={position + 1} />
              <span className="grid min-w-0">
                <span className="truncate">{item.title}</span>
                <span className="truncate text-xs font-normal text-muted-foreground">
                  {item.status}
                </span>
              </span>
            </Button>
          </li>
        ))}
      </ol>
      <div
        id={panel}
        role="group"
        aria-label={step.title}
        className="grid gap-space-medium p-space-large text-[0.8125rem]/5"
      >
        {step.content}
      </div>
      <div className="flex flex-wrap items-center justify-between gap-space-small border-t px-space-large py-space-medium">
        <p className="text-xs text-muted-foreground tabular-nums">
          Step {index + 1} of {steps.length}
        </p>
        <div className="flex gap-space-small">
          <Button
            variant="outline"
            disabled={!previous}
            onClick={() => previous && go(previous.value)}
          >
            <Icon icon={ArrowLeft01Icon} data-icon="inline-start" />
            Back
          </Button>
          <Button
            variant="outline"
            disabled={!next}
            onClick={() => next && go(next.value)}
          >
            Next
            <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
          </Button>
        </div>
      </div>
    </div>
  )
}

function Marker({
  state = "idle",
  number,
}: {
  state?: GuideStep["state"]
  number: number
}) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums",
        state === "idle" && "text-muted-foreground",
        state === "current" &&
          "border-blueprint bg-blueprint-muted font-semibold text-blueprint-hover",
        state === "done" && "border-success/40 text-success",
        state === "problem" && "border-warning/40 text-warning"
      )}
    >
      {state === "done" ? (
        <Icon icon={Tick02Icon} className="size-3.5" />
      ) : state === "problem" ? (
        <Icon icon={Alert02Icon} className="size-3.5" />
      ) : (
        number
      )}
    </span>
  )
}

export { StepGuide }
