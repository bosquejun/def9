import { ModuleLink, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@def9/ui/components/tooltip"
import { useSuspenseQuery } from "@tanstack/react-query"
import { ChartIncreaseIcon } from "@hugeicons/core-free-icons"

import { contract } from "../contract.ts"

/** A top bar button that opens the most wanted request. */
export function TopRequest() {
  const { q } = useModule(contract)
  const { data } = useSuspenseQuery(
    q.listTopFeedbacks.queryOptions({ limit: 1 })
  )
  const [top] = data.data
  if (!top) return null
  const label = `Most wanted: ${top.title}`
  return (
    <Tooltip>
      <TooltipTrigger
        render={
          <Button
            variant="ghost"
            size="icon-sm"
            aria-label={label}
            render={<ModuleLink to="/$id" params={{ id: top.id }} />}
          />
        }
      >
        <Icon icon={ChartIncreaseIcon} />
      </TooltipTrigger>
      <TooltipContent>{label}</TooltipContent>
    </Tooltip>
  )
}
