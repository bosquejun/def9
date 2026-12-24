import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import { Tick02Icon } from "@hugeicons/core-free-icons"
import { Fragment, type ReactNode } from "react"

import { initials } from "./format.ts"
import { PersonPicker, type Member } from "./members.tsx"

export type Step = { label: string; summary: ReactNode }

/**
 * Where the visitor is in creating a role. A step already reached opens
 * again with a click; one further on waits until its turn.
 */
export function Stepper({
  steps,
  current,
  reached,
  onSelect,
}: {
  steps: readonly Step[]
  current: number
  /** The furthest step opened so far. */
  reached: number
  onSelect: (index: number) => void
}) {
  return (
    <ol aria-label="Steps" className="flex items-center gap-space-small">
      {steps.map((step, index) => {
        const done = index < current
        const active = index === current
        return (
          <Fragment key={step.label}>
            {index ? (
              <li
                aria-hidden
                className={cn(
                  "h-px min-w-space-medium flex-1",
                  done || active ? "bg-blueprint" : "bg-border"
                )}
              />
            ) : null}
            <li className="min-w-0">
              <Button
                variant="ghost"
                className="h-auto gap-space-small px-space-small py-space-xsmall text-left"
                aria-current={active ? "step" : undefined}
                disabled={index > reached}
                focusableWhenDisabled={false}
                onClick={() => onSelect(index)}
              >
                <span
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border text-xs tabular-nums",
                    active &&
                      "border-blueprint bg-blueprint-muted font-semibold text-blueprint-hover",
                    done && "border-blueprint text-blueprint-hover",
                    !active && !done && "text-muted-foreground"
                  )}
                >
                  {done ? (
                    <Icon icon={Tick02Icon} className="size-3.5" />
                  ) : (
                    index + 1
                  )}
                </span>
                {/* A phone shows only the open step's name, so all three fit. */}
                <span
                  className={cn("grid min-w-0", !active && "max-sm:sr-only")}
                >
                  <span
                    className={cn(
                      "text-sm",
                      !active && "text-muted-foreground"
                    )}
                  >
                    {step.label}
                  </span>
                  <span className="hidden truncate text-xs font-normal text-muted-foreground tabular-nums sm:block">
                    {step.summary}
                  </span>
                </span>
              </Button>
            </li>
          </Fragment>
        )
      })}
    </ol>
  )
}

/**
 * Who gets the role once it's created: a picker, then the people chosen so
 * far, each with a way to take them off the list.
 */
export function PeopleStep({
  people,
  onChange,
}: {
  people: readonly Member[]
  onChange: (people: Member[]) => void
}) {
  return (
    <div className="grid gap-space-large">
      <div className="flex flex-wrap items-center justify-between gap-space-medium">
        <p className="text-pretty text-muted-foreground">
          They get what the role grants as soon as it&apos;s created.
        </p>
        <PersonPicker
          exclude={new Set(people.map(({ id }) => id))}
          onPick={(person) => onChange([...people, person])}
        />
      </div>
      {people.length ? (
        <ul className="divide-y rounded-lg border">
          {people.map((person) => {
            const label = person.name ?? person.email
            return (
              <li
                key={person.id}
                className="flex items-center gap-space-small px-space-medium py-space-small"
              >
                <Avatar>
                  <AvatarFallback className="text-xs font-medium">
                    {initials(label)}
                  </AvatarFallback>
                </Avatar>
                <span className="grid min-w-0 flex-1">
                  <span className="truncate font-medium">{label}</span>
                  {person.name ? (
                    <span className="truncate text-sm text-muted-foreground">
                      {person.email}
                    </span>
                  ) : null}
                </span>
                <Button
                  variant="ghost"
                  size="sm"
                  aria-label={`Take ${label} off the list`}
                  onClick={() =>
                    onChange(people.filter(({ id }) => id !== person.id))
                  }
                >
                  Remove
                </Button>
              </li>
            )
          })}
        </ul>
      ) : (
        <p className="rounded-lg border border-dashed px-space-large py-space-xlarge text-center text-pretty text-muted-foreground">
          Nobody yet. You can skip this and give the role to people later from
          its People tab.
        </p>
      )}
    </div>
  )
}
