import { Badge } from "@def9/ui/components/badge"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import { ArrowDown01Icon, ShieldKeyIcon } from "@hugeicons/core-free-icons"
import { useId } from "react"

import { changesAccess } from "../../roles.ts"
import type { PermissionSet } from "./grouping.ts"
import {
  Count,
  ResourceList,
  SetAll,
  type RowState,
} from "./permission-rows.tsx"

type SectionProps = RowState & {
  title: string
  sets: PermissionSet[]
  note?: string
  open: boolean
  onOpenChange: (open: boolean) => void
}

/**
 * One module as a section that folds away. Its header keeps what matters
 * when it's closed: a box that sets every permission in it, how many it
 * grants, whether one of them changes access, and how many changes wait to
 * be saved.
 */
export function ModuleSection({
  title,
  sets,
  note,
  open,
  onOpenChange,
  ...state
}: SectionProps) {
  const id = useId()
  const names = sets.flatMap(({ permissions }) =>
    permissions.map(({ name }) => name)
  )
  const changes = names.filter(
    (name) => state.chosen.has(name) !== state.saved.has(name)
  ).length
  const risky = names.some(
    (name) => changesAccess.includes(name) && state.chosen.has(name)
  )

  return (
    <section
      aria-labelledby={`${id}-title`}
      className="overflow-hidden rounded-lg border bg-card"
    >
      <div
        className={cn(
          "flex items-center gap-space-small bg-muted/30 px-space-medium transition-colors duration-100 hover:bg-muted/50",
          open && "border-b"
        )}
      >
        <SetAll names={names} label={`All ${title} permissions`} {...state} />
        <h2 id={`${id}-title`} className="min-w-0 flex-1">
          <Button
            variant="ghost"
            aria-expanded={open}
            aria-controls={`${id}-body`}
            onClick={() => onOpenChange(!open)}
            className="h-auto w-full justify-start gap-space-small rounded-sm px-0 py-space-medium text-left font-normal hover:bg-transparent active:not-aria-[haspopup]:translate-y-0 aria-expanded:bg-transparent dark:hover:bg-transparent dark:aria-expanded:bg-transparent"
          >
            <span className="text-sm font-semibold">{title}</span>
            {risky ? (
              <Badge variant="warning">
                <Icon icon={ShieldKeyIcon} />
                Changes access
              </Badge>
            ) : null}
            {changes ? (
              <Badge variant="info" className="tabular-nums">
                {changes} unsaved
              </Badge>
            ) : null}
            <span className="ml-auto flex items-center gap-space-medium">
              <Count names={names} chosen={state.chosen} />
              <Icon
                icon={ArrowDown01Icon}
                className={cn(
                  "size-4 text-muted-foreground transition-transform duration-200 ease-out motion-reduce:transition-none",
                  open && "rotate-180"
                )}
              />
            </span>
          </Button>
        </h2>
      </div>
      <div
        id={`${id}-body`}
        role="region"
        aria-labelledby={`${id}-title`}
        inert={!open}
        className={cn(
          "grid transition-[grid-template-rows] duration-200 ease-out motion-reduce:transition-none",
          open ? "grid-rows-[1fr]" : "grid-rows-[0fr]"
        )}
      >
        <div className="min-h-0 overflow-hidden">
          {note ? (
            <p className="border-b px-space-medium py-space-small text-sm text-pretty text-muted-foreground">
              {note}
            </p>
          ) : null}
          <ResourceList sets={sets} {...state} />
        </div>
      </div>
    </section>
  )
}
