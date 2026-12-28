import { ModuleLink, useModule, useTenant } from "@def9/admin-kit"
import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
import { Badge } from "@def9/ui/components/badge"
import { Icon } from "@def9/ui/components/icon"
import { Skeleton } from "@def9/ui/components/skeleton"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { ShieldKeyIcon } from "@hugeicons/core-free-icons"
import { useQuery } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import { changesAccess, isBuiltInRole, ownerRole } from "../../roles.ts"
import { modulesReached, permissionsFor, type RoleSummary } from "./access.ts"
import { formatDate, initials } from "./format.ts"
import type { PermissionInfo } from "./grouping.ts"

/**
 * Every role with who holds it, how much it grants and where. Roles that can
 * change access are marked, since whoever holds one can grant anything.
 */
export function RoleTable({
  roles,
  grants,
  installed,
}: {
  roles: readonly RoleSummary[]
  grants: ReadonlyMap<string, ReadonlySet<string>>
  installed: readonly PermissionInfo[]
}) {
  const { id: tenant } = useTenant()
  return (
    <Table>
      <RoleTableHeader />
      <TableBody>
        {roles.map((role) => {
          const granted = grants.get(role.id) ?? new Set<string>()
          const modules = modulesReached(granted)
          return (
            <TableRow key={role.id} className="relative">
              <TableCell className="py-space-small whitespace-normal">
                <div className="flex flex-wrap items-center gap-x-space-small gap-y-space-xsmall">
                  <ModuleLink
                    to="/roles/$id"
                    params={{ id: role.id }}
                    // The link covers the row, so the whole row opens the role.
                    className="font-medium wrap-anywhere outline-none after:absolute after:inset-0 focus-visible:after:rounded-md focus-visible:after:ring-2 focus-visible:after:ring-ring"
                  >
                    {role.name}
                  </ModuleLink>
                  {isBuiltInRole(role.id) ? (
                    <Badge variant="outline">Built in</Badge>
                  ) : null}
                  {changesAccess.some((name) => granted.has(name)) ? (
                    <Badge variant="warning">
                      <Icon icon={ShieldKeyIcon} />
                      Manages access
                    </Badge>
                  ) : null}
                </div>
                <p className="text-xs text-muted-foreground">
                  {modules.length ? modules.join(", ") : "No permissions yet"}
                </p>
              </TableCell>
              {tenant === null ? (
                <TableCell>
                  {role.id === ownerRole.id ? (
                    <span className="text-muted-foreground">
                      Held in organizations
                    </span>
                  ) : (
                    <Members roleId={role.id} />
                  )}
                </TableCell>
              ) : null}
              <TableCell>
                <Coverage
                  granted={granted.size}
                  total={permissionsFor(role.id, installed).length}
                />
              </TableCell>
              <TableCell className="hidden text-right text-muted-foreground tabular-nums md:table-cell">
                {formatDate(role.createdAt)}
              </TableCell>
            </TableRow>
          )
        })}
      </TableBody>
    </Table>
  )
}

/**
 * The table's columns, which its skeleton shares. Who holds an organization's
 * roles is on its Members page instead.
 */
export function RoleTableHeader() {
  const { id: tenant } = useTenant()
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead className="w-2/5">Role</TableHead>
        {tenant === null ? (
          <TableHead className="w-1/4">Members</TableHead>
        ) : null}
        <TableHead>Permissions</TableHead>
        <TableHead className="hidden w-32 text-right md:table-cell">
          Added
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

/** How much of everything installed a role grants, as a count and a bar. */
function Coverage({ granted, total }: { granted: number; total: number }) {
  const share = total ? Math.round((granted / total) * 100) : 0
  return (
    <span className="flex items-center gap-space-medium">
      <span className="text-muted-foreground tabular-nums">
        <span className="text-foreground">{granted}</span> of {total}
      </span>
      <span
        aria-hidden
        className="hidden h-1.5 w-full max-w-40 overflow-hidden rounded-full bg-muted md:block"
      >
        <span
          className="block h-full rounded-full bg-blueprint"
          style={{ width: `${share}%` }}
        />
      </span>
    </span>
  )
}

/** The first few people who hold a role, and how many hold it. */
function Members({ roleId }: { roleId: string }) {
  const { q } = useModule(contract)
  const { data, error } = useQuery(
    q.listRoleMembers.queryOptions({ id: roleId, limit: 100 })
  )
  if (error) return <span className="text-muted-foreground">–</span>
  if (!data) {
    return (
      <span className="flex items-center gap-space-small">
        <Skeleton className="size-8 rounded-full" />
        <span className="sr-only">Loading members</span>
      </span>
    )
  }
  const members = data.data
  if (!members.length) {
    return <span className="text-muted-foreground">Nobody</span>
  }
  const more = data.meta.pagination.hasMore
  // Four circles at most: everyone when they fit, else three and a count.
  const shown = members.length > 4 || more ? members.slice(0, 3) : members
  const rest = members.length - shown.length
  const names = members.map((member) => member.name ?? member.email)
  const count = `${members.length}${more ? "+" : ""} ${members.length === 1 && !more ? "person" : "people"}`
  return (
    <span className="flex items-center gap-space-medium">
      <span
        role="img"
        aria-label={`${count}: ${names.join(", ")}`}
        title={names.join(", ")}
        className="flex w-fit -space-x-space-xsmall"
      >
        {shown.map((member) => (
          <Avatar key={member.id} className="ring-2 ring-background">
            <AvatarFallback className="text-xs font-medium">
              {initials(member.name ?? member.email)}
            </AvatarFallback>
          </Avatar>
        ))}
        {rest > 0 ? (
          <Avatar className="ring-2 ring-background">
            <AvatarFallback className="text-xs font-medium tabular-nums">
              +{rest}
              {more ? "+" : ""}
            </AvatarFallback>
          </Avatar>
        ) : null}
      </span>
      <span aria-hidden className="text-muted-foreground tabular-nums">
        {count}
      </span>
    </span>
  )
}
