import { ModuleLink } from "@def9/admin-kit"
import { Icon } from "@def9/ui/components/icon"
import { cn } from "@def9/ui/lib/utils"
import {
  MinusSignIcon,
  ShieldKeyIcon,
  Tick02Icon,
} from "@hugeicons/core-free-icons"
import { Fragment } from "react"

import { changesAccess } from "../../roles.ts"
import { permissionRows, type RoleSummary } from "./access.ts"
import { humanize, permissionLabel, type PermissionInfo } from "./grouping.ts"

/**
 * Every permission against every role, to see at a glance what each role
 * grants and where two roles overlap. Editing happens on a role's own page;
 * its column heading opens it.
 */
export function RoleMatrix({
  roles,
  grants,
  installed,
}: {
  roles: readonly RoleSummary[]
  grants: ReadonlyMap<string, ReadonlySet<string>>
  installed: readonly PermissionInfo[]
}) {
  const modules = permissionRows(installed, grants)

  return (
    <div className="grid gap-space-small">
      <div className="overflow-x-auto rounded-lg border bg-card">
        <table className="w-full border-separate border-spacing-0 text-sm">
          <caption className="sr-only">
            Which permissions each role grants
          </caption>
          <thead>
            <tr>
              <th
                scope="col"
                className="sticky left-0 z-10 min-w-52 border-b bg-card px-space-medium py-space-small text-left align-bottom text-xs font-medium text-muted-foreground"
              >
                Permission
              </th>
              {roles.map((role) => (
                <th
                  key={role.id}
                  scope="col"
                  className="border-b border-l px-space-medium py-space-small text-center align-bottom font-medium whitespace-nowrap"
                >
                  <ModuleLink
                    to="/roles/$id"
                    params={{ id: role.id }}
                    className="block underline-offset-4 hover:underline"
                  >
                    {role.name}
                  </ModuleLink>
                  <span className="block text-xs font-normal text-muted-foreground tabular-nums">
                    {grants.get(role.id)?.size ?? 0} granted
                  </span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {modules.map(({ label, rows }) => (
              <Fragment key={label}>
                <tr>
                  <th
                    scope="colgroup"
                    colSpan={roles.length + 1}
                    className="border-b bg-muted/40 px-space-medium py-space-xsmall text-left text-xs font-semibold"
                  >
                    {/* Sticky so the name stays readable while scrolling sideways. */}
                    <span className="sticky left-space-medium">{label}</span>
                  </th>
                </tr>
                {rows.map(({ resource, permission }) => (
                  <tr
                    key={permission.name}
                    className="group/row [&:not(:last-child)>*]:border-b"
                  >
                    <th
                      scope="row"
                      className="sticky left-0 z-10 bg-card px-space-medium py-space-xsmall text-left font-normal whitespace-nowrap group-hover/row:bg-muted"
                    >
                      <span className="flex items-center gap-space-xsmall">
                        <span>
                          {resource ? (
                            <span className="text-muted-foreground">
                              {humanize(resource)}:{" "}
                            </span>
                          ) : null}
                          <span className="font-medium">
                            {permission.description
                              ? permissionLabel(permission)
                              : permission.name}
                          </span>
                        </span>
                        {changesAccess.includes(permission.name) ? (
                          <span
                            title="Changes access: whoever holds it can grant any permission"
                            className="text-warning"
                          >
                            <Icon icon={ShieldKeyIcon} className="size-3.5" />
                            <span className="sr-only">
                              Changes access: whoever holds it can grant any
                              permission
                            </span>
                          </span>
                        ) : null}
                      </span>
                      {permission.description ? (
                        <code className="font-mono text-xs text-muted-foreground">
                          {permission.name}
                        </code>
                      ) : null}
                    </th>
                    {roles.map((role) => (
                      <Cell
                        key={role.id}
                        granted={grants.get(role.id)?.has(permission.name)}
                      />
                    ))}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-xs text-muted-foreground">
        People get every permission any of their roles grants. Open a role to
        change what it grants.
      </p>
    </div>
  )
}

function Cell({ granted }: { granted: boolean | undefined }) {
  return (
    <td
      className={cn(
        "border-l text-center group-hover/row:bg-muted",
        granted && "bg-blueprint-muted/30"
      )}
    >
      {granted ? (
        <Icon icon={Tick02Icon} className="mx-auto size-4 text-foreground" />
      ) : (
        <Icon
          icon={MinusSignIcon}
          className="mx-auto size-3 text-muted-foreground/50"
        />
      )}
      <span className="sr-only">{granted ? "Granted" : "Not granted"}</span>
    </td>
  )
}
