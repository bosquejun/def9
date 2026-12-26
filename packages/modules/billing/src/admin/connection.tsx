import { StepGuide, type GuideStep } from "@def9/ui/components/step-guide"

import type { Setup } from "./attention.ts"
import { useConnectionSteps } from "./connection-steps.tsx"
import type { Step } from "./steps.tsx"

/** How the guide shows each state. */
const states: Record<Step["state"], Pick<GuideStep, "status" | "state">> = {
  ok: { status: "Works", state: "done" },
  problem: { status: "Problem", state: "problem" },
  todo: { status: "To do", state: "current" },
  waiting: { status: "Waiting", state: "idle" },
  optional: { status: "Optional", state: "idle" },
}

function Tasks({ step: { tasks, more } }: { step: Step }) {
  return (
    <>
      {tasks ? (
        <ol className="grid w-full list-decimal gap-space-medium pl-space-large marker:text-muted-foreground">
          {tasks.map(({ id, content }) => (
            <li key={id} className="pl-space-xsmall">
              <div className="grid justify-items-start gap-space-small">
                {content}
              </div>
            </li>
          ))}
        </ol>
      ) : null}
      {more ? (
        <div className="grid w-full justify-items-start gap-space-small">
          {more}
        </div>
      ) : null}
    </>
  )
}

function Heading({ steps }: { steps: Step[] }) {
  const needed = steps.filter(({ state }) => state !== "optional")
  const done = needed.filter(({ state }) => state === "ok").length
  return (
    <div className="flex items-baseline justify-between gap-space-medium">
      <h2 className="text-sm font-semibold">Connection</h2>
      <p className="text-xs text-muted-foreground tabular-nums">
        {done === needed.length
          ? "Everything is ready"
          : `${done} of ${needed.length} ready`}
      </p>
    </div>
  )
}

/**
 * What connects the app to the provider, in the order to set it up. The first step
 * that needs someone is open.
 */
export function Connection({ setup }: { setup: Setup }) {
  const steps = useConnectionSteps(setup)
  const next = steps.find(
    ({ state }) => state === "todo" || state === "problem"
  )
  const guide = steps.map((step) => ({
    value: step.id,
    title: step.title,
    ...states[step.state],
    content: (
      <>
        {step.text ? (
          <p className="max-w-prose text-pretty text-muted-foreground">
            {step.text}
          </p>
        ) : null}
        <Tasks step={step} />
      </>
    ),
  }))
  return (
    <section aria-label="Connection" className="grid gap-space-medium">
      <Heading steps={steps} />
      <StepGuide label="Connection" steps={guide} defaultValue={next?.id} />
    </section>
  )
}
