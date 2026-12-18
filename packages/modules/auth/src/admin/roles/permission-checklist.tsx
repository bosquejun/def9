import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { Input } from "@def9/ui/components/input"
import { Label } from "@def9/ui/components/label"
import { Tabs, TabsList, TabsTrigger } from "@def9/ui/components/tabs"
import {
  ArrowExpand02Icon,
  ArrowShrink02Icon,
  Search01Icon,
} from "@hugeicons/core-free-icons"
import { useId, useState, type ReactNode } from "react"

import {
  groupPermissions,
  humanize,
  permissionLabel,
  type PermissionInfo,
  type PermissionSet,
} from "./grouping.ts"
import { ModuleSection } from "./module-section.tsx"
import type { RowState } from "./permission-rows.tsx"

type ChecklistProps = RowState & {
  installed: readonly PermissionInfo[]
  /** Controls placed before the view switch, such as a way to copy a role. */
  actions?: ReactNode
  /** A line under the toolbar. */
  note?: ReactNode
}

/**
 * Every installed permission as checkboxes, by module and resource, under a
 * toolbar: how many are chosen, which ones to show, a filter, and a button
 * that opens or closes every module. What's chosen belongs to the caller.
 */
export function PermissionChecklist({
  installed,
  actions,
  note,
  ...state
}: ChecklistProps) {
  const { chosen, saved } = state
  const [filter, setFilter] = useState("")
  const filterId = useId()
  const [view, setView] = useState<View>("all")
  // Every module starts open while the list is short enough to read whole.
  const [closed, setClosed] = useState<ReadonlySet<string>>(() =>
    installed.length > openUpTo
      ? new Set(groupPermissions(installed).map(({ module }) => module))
      : new Set()
  )

  const known = new Set(installed.map(({ name }) => name))
  // Grants of a module that is no longer installed stay until removed, and
  // stay listed until saved so an unchecked one can be checked again.
  const orphans = [...new Set([...saved, ...chosen])]
    .filter((name) => !known.has(name))
    .sort()

  const shown = (name: string) =>
    view === "all" || (view === "granted") === saved.has(name)
  const modules = groupPermissions(installed)
    .map(({ module, sets }) => ({
      module,
      sets: matching(sets, module, filter, shown),
    }))
    .filter(({ sets }) => sets.length)
  const strays = matching(
    [
      {
        resource: "",
        permissions: orphans.map((name) => ({ name, description: "" })),
      },
    ],
    "",
    filter,
    shown
  )
  // A search or a view shows every module it finds, open.
  const narrowed = filter.trim() !== "" || view !== "all"
  const isOpen = (module: string) => narrowed || !closed.has(module)
  const anyOpen = modules.some(({ module }) => isOpen(module))
  const setOpen = (module: string, open: boolean) =>
    setClosed((current) => {
      const next = new Set(current)
      if (open) next.delete(module)
      else next.add(module)
      return next
    })

  return (
    <div className="grid gap-space-xlarge">
      <div className="grid gap-space-small">
        <div className="flex flex-wrap items-center gap-space-small">
          <p className="mr-auto text-muted-foreground tabular-nums">
            Grants{" "}
            <span className="font-medium text-foreground">
              {[...chosen].filter((name) => known.has(name)).length}
            </span>{" "}
            of {installed.length} permissions
          </p>
          {actions}
          <ViewSwitch value={view} onChange={setView} />
          <div className="relative w-full max-sm:order-last sm:w-44">
            <Label htmlFor={filterId} className="sr-only">
              Filter permissions
            </Label>
            <Icon
              icon={Search01Icon}
              className="pointer-events-none absolute top-1/2 left-space-small size-4 -translate-y-1/2 text-muted-foreground"
            />
            <Input
              type="search"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
              placeholder="Filter permissions"
              id={filterId}
              className="pl-space-xxlarge"
            />
          </div>
          <Button
            variant="outline"
            size="icon"
            disabled={narrowed}
            aria-label={anyOpen ? "Collapse all modules" : "Expand all modules"}
            title={anyOpen ? "Collapse all" : "Expand all"}
            onClick={() =>
              setClosed(
                anyOpen
                  ? new Set(modules.map(({ module }) => module))
                  : new Set()
              )
            }
          >
            <Icon icon={anyOpen ? ArrowShrink02Icon : ArrowExpand02Icon} />
          </Button>
        </div>
        {note}
      </div>
      <div className="grid gap-space-medium">
        {modules.map(({ module, sets }) => (
          <ModuleSection
            key={module}
            title={humanize(module)}
            sets={sets}
            open={isOpen(module)}
            onOpenChange={(open) => setOpen(module, open)}
            {...state}
          />
        ))}
        {strays.length ? (
          <ModuleSection
            title="Not installed"
            note="The role still grants these, but no installed module declares them. Uncheck them to remove them."
            sets={strays}
            open={isOpen("")}
            onOpenChange={(open) => setOpen("", open)}
            {...state}
          />
        ) : null}
      </div>
      {!modules.length && !strays.length ? (
        <p className="text-muted-foreground">
          {filter.trim()
            ? `No permissions match “${filter.trim()}”.`
            : view === "granted"
              ? "This role grants nothing yet."
              : "This role grants every installed permission."}
        </p>
      ) : null}
    </div>
  )
}

type View = "all" | "granted" | "not"

/** Past this many permissions, modules start closed. */
const openUpTo = 24

const views: { value: View; label: string }[] = [
  { value: "all", label: "All" },
  { value: "granted", label: "Granted" },
  { value: "not", label: "Not granted" },
]

/** Shows every permission, or only the ones the role grants or doesn't. */
function ViewSwitch({
  value,
  onChange,
}: {
  value: View
  onChange: (value: View) => void
}) {
  return (
    <Tabs value={value} onValueChange={(next) => onChange(next as View)}>
      <TabsList aria-label="Show">
        {views.map((view) => (
          <TabsTrigger key={view.value} value={view.value}>
            {view.label}
          </TabsTrigger>
        ))}
      </TabsList>
    </Tabs>
  )
}

/**
 * The permissions shown in the current view whose name, label, description, resource or module
 * contains the filter, keeping only sets that still have some.
 */
function matching(
  sets: PermissionSet[],
  module: string,
  filter: string,
  shown: (name: string) => boolean
) {
  const term = filter.trim().toLowerCase()
  return sets
    .map(({ resource, permissions }) => ({
      resource,
      permissions: permissions.filter(
        (permission) =>
          shown(permission.name) &&
          (!term ||
            [
              permission.name,
              permission.description,
              permissionLabel(permission),
              humanize(resource),
              humanize(module),
            ].some((text) => text.toLowerCase().includes(term)))
      ),
    }))
    .filter(({ permissions }) => permissions.length)
}
