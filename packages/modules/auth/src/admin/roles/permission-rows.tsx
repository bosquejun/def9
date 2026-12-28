import { Badge } from "@def9/ui/components/badge"
import { Checkbox } from "@def9/ui/components/checkbox"
import { Label } from "@def9/ui/components/label"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  Alert02Icon,
  LockIcon,
  ShieldKeyIcon,
} from "@hugeicons/core-free-icons"
import { useId, type ReactNode } from "react"

import { changesAccess } from "../../roles.ts"
import {
  humanize,
  permissionLabel,
  type PermissionInfo,
  type PermissionSet,
} from "./grouping.ts"

export type RowState = {
  chosen: ReadonlySet<string>
  saved: ReadonlySet<string>
  locked: (name: string) => boolean
  /** Why rows are locked, shown on each. Leave it out when a note above says so. */
  lockLabel?: string | undefined
  onToggle: (names: readonly string[], on: boolean) => void
}

/**
 * A module's permissions, one row each: a resource with several permissions
 * gets its own box over them, and one with a single permission reads as a
 * phrase, such as "Manage API keys".
 */
export function ResourceList({
  sets,
  ...state
}: RowState & { sets: PermissionSet[] }) {
  return (
    <ul className="divide-y">
      {sets.map((set) =>
        set.permissions.length === 1 ? (
          <li key={set.resource || set.permissions[0].name}>
            <PermissionRow
              permission={set.permissions[0]}
              resource={set.resource}
              {...state}
            />
          </li>
        ) : (
          <li key={set.resource}>
            <ResourceGroup set={set} {...state} />
          </li>
        )
      )}
    </ul>
  )
}

/** A resource with several permissions, such as users: list, view, update. */
function ResourceGroup({ set, ...state }: RowState & { set: PermissionSet }) {
  const id = useId()
  const names = set.permissions.map(({ name }) => name)
  const title = humanize(set.resource)
  return (
    <div role="group" aria-labelledby={id} className="py-space-xsmall">
      <div className="flex items-center justify-between gap-space-medium px-space-medium py-space-xsmall">
        <SetAll names={names} label={`All ${title} permissions`} {...state}>
          <span id={id} className="text-sm font-medium">
            {title}
          </span>
        </SetAll>
        <Count names={names} chosen={state.chosen} />
      </div>
      <ul>
        {set.permissions.map((permission) => (
          <li key={permission.name} className="pl-space-large">
            <PermissionRow permission={permission} {...state} />
          </li>
        ))}
      </ul>
    </div>
  )
}

/** A checkbox that turns every permission it covers on or off. */
export function SetAll({
  names,
  label,
  chosen,
  locked,
  onToggle,
  children,
}: RowState & {
  names: readonly string[]
  label: string
  children?: ReactNode
}) {
  const free = names.filter((name) => !locked(name))
  const on = names.filter((name) => chosen.has(name)).length
  return (
    <Label className="font-normal has-disabled:cursor-not-allowed">
      <Checkbox
        checked={on === names.length}
        indeterminate={on > 0 && on < names.length}
        disabled={!free.length}
        onCheckedChange={(checked) => onToggle(free, checked)}
        aria-label={label}
      />
      {children}
    </Label>
  )
}

export function Count({
  names,
  chosen,
}: {
  names: readonly string[]
  chosen: ReadonlySet<string>
}) {
  const on = names.filter((name) => chosen.has(name)).length
  return (
    <p className="text-xs text-muted-foreground tabular-nums">
      {on} of {names.length}
    </p>
  )
}

/**
 * One permission: what it's called, what it allows, its full name, and
 * whether it's locked, changes access, or waits to be saved.
 */
function PermissionRow({
  permission,
  resource,
  chosen,
  saved,
  locked: isLocked,
  lockLabel,
  onToggle,
}: RowState & { permission: PermissionInfo; resource?: string }) {
  const { name, description } = permission
  const checked = chosen.has(name)
  const locked = isLocked(name)
  const risky = changesAccess.includes(name)
  const change = checked === saved.has(name) ? null : checked ? "on" : "off"
  const title = rowTitle(permission, resource)

  return (
    <Label
      className={cn(
        "items-start px-space-medium py-space-small leading-normal font-normal transition-colors duration-100 select-auto hover:bg-muted/40",
        locked && "cursor-not-allowed hover:bg-transparent"
      )}
    >
      <span className="flex h-5 items-center">
        <Checkbox
          checked={checked}
          disabled={locked}
          onCheckedChange={(on) => onToggle([name], on)}
        />
      </span>
      <span className="grid min-w-0 flex-1 gap-space-xsmall">
        <span className="flex flex-wrap items-center gap-x-space-small gap-y-space-xsmall">
          <span className="font-medium">{title}</span>
          {details(description, title) ? (
            <span className="text-pretty text-muted-foreground">
              {details(description, title)}
            </span>
          ) : null}
          {locked && lockLabel ? (
            <span className="flex items-center gap-space-xsmall text-xs text-muted-foreground">
              <Icon icon={LockIcon} className="size-3.5" />
              {lockLabel}
            </span>
          ) : null}
          {permission.scope === "app" ? (
            <Badge
              variant="outline"
              title="Counts only for someone who holds the role app-wide"
            >
              App-wide
            </Badge>
          ) : null}
          {risky ? (
            <Badge variant="warning">
              <Icon icon={ShieldKeyIcon} />
              Changes access
            </Badge>
          ) : null}
          {change ? (
            <Badge variant={change === "on" ? "info" : "destructive"}>
              {change === "on" ? "Adding" : "Removing"}
            </Badge>
          ) : null}
          <code className="ml-auto font-mono text-xs text-muted-foreground">
            {name}
          </code>
        </span>
        {risky && checked && !locked ? (
          <span className="flex items-center gap-space-xsmall text-warning">
            <Icon icon={Alert02Icon} className="size-3.5 shrink-0" />
            {permission.grantable === undefined
              ? "Anyone with this role can give themselves any permission."
              : "Anyone with this role can change other roles here, up to the permissions they have."}
          </span>
        ) : null}
      </span>
    </Label>
  )
}

/**
 * A resource with one permission reads as a phrase, such as "Manage API
 * keys", rather than a heading over a single row.
 */
function rowTitle(permission: PermissionInfo, resource?: string) {
  const label = permissionLabel(permission)
  if (!permission.description) return permission.name
  if (!resource) return label
  const noun = humanize(resource)
  return `${label} ${/^[A-Z]{2}/.test(noun) ? noun : noun[0].toLowerCase() + noun.slice(1)}`
}

/**
 * The description, without a first sentence that only repeats the title,
 * as in "Open the admin. Each screen also needs…".
 */
function details(description: string, title: string) {
  const lower = description.toLowerCase()
  const repeated = title.toLowerCase()
  if (lower === repeated || lower === `${repeated}.`) return ""
  if (lower.startsWith(`${repeated}. `)) {
    return description.slice(repeated.length + 2)
  }
  return description
}
