import { useModule } from "@def9/admin-kit"
import { useQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import type { Setup } from "./attention.ts"

/** What the wait is for, by what the provider says about the key. */
const waits: Record<Setup["key"], (provider: string) => [string, string]> = {
  missing: (provider) => [
    `Waiting for a ${provider} key`,
    "Set it in step 1 and restart the app.",
  ],
  refused: (provider) => [
    `Waiting for a key that ${provider} accepts`,
    "Fix it in step 1 and restart the app.",
  ],
  unreachable: (provider) => [
    `Waiting for ${provider} to answer`,
    "There’s nothing to do here.",
  ],
  working: (provider) => [
    `Waiting for the prices from ${provider}`,
    "There’s nothing to do here.",
  ],
}

/** Checks again until the app has read the prices, then the step changes. */
export function PricesWaiting({ setup }: { setup: Setup }) {
  const { q } = useModule(contract)
  useQuery({
    ...q.getSetup.queryOptions({}),
    // Without a key the app doesn't ask the provider, so it can answer often.
    refetchInterval: setup.key === "missing" ? 4_000 : 30_000,
  })
  const [title, text] = waits[setup.key](setup.provider.name)
  return (
    <div className="flex items-center gap-space-large">
      <span className="def9-loader-art w-10! shrink-0" aria-hidden />
      <div role="status" className="grid gap-space-xsmall">
        <p className="font-semibold">{title}</p>
        <p className="max-w-prose text-pretty text-muted-foreground">
          {text} This page keeps checking, and the step updates by itself.
        </p>
      </div>
    </div>
  )
}
