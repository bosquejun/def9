import {
  AdminPage,
  PageTabs,
  useModule,
  useModuleParams,
} from "@def9/admin-kit"
import {
  CheckListIcon,
  Settings02Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import { usePrefetchQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../../contract.ts"
import { systemAdminRole } from "../../roles.ts"
import { RoleDetails } from "./details.tsx"
import { RoleMembers } from "./members.tsx"
import { PermissionEditor } from "./permissions.tsx"

/**
 * One role, in tabs: the permissions it grants, who holds it, and its name
 * and removal under General.
 */
export default function RoleSettings() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const queries = {
    role: q.roles.get.queryOptions({ id }),
    installed: q.listPermissions.queryOptions({}),
    granted: q.getRolePermissions.queryOptions({ id }),
  }
  // Start all three at once rather than one after another.
  usePrefetchQuery(queries.installed)
  usePrefetchQuery(queries.granted)
  const { data: role } = useSuspenseQuery(queries.role)
  const { data: installed } = useSuspenseQuery(queries.installed)
  const { data: granted } = useSuspenseQuery(queries.granted)
  const builtIn = role.id === systemAdminRole.id

  return (
    <AdminPage
      back={{ to: "/roles", label: "Roles" }}
      title={role.name}
      description={
        builtIn
          ? "The first admin holds this role. It gets each new permission an installed module declares."
          : "People who hold this role get every permission it grants."
      }
    >
      <PageTabs
        label="Role"
        // Three tabs fit across the top, which leaves the permissions the
        // whole width.
        orientation="horizontal"
        tabs={[
          {
            value: "permissions",
            label: "Permissions",
            icon: CheckListIcon,
            content: (
              <PermissionEditor
                // Saved grants from another tab start the editor over.
                key={granted.permissions.join(" ")}
                roleId={role.id}
                installed={installed}
                granted={granted.permissions}
                keepsManage={builtIn}
              />
            ),
          },
          {
            value: "members",
            label: "Members",
            icon: UserMultiple02Icon,
            content: (
              <Suspense
                fallback={
                  <p className="text-sm text-muted-foreground">
                    Loading members…
                  </p>
                }
              >
                <RoleMembers roleId={role.id} />
              </Suspense>
            ),
          },
          {
            value: "general",
            label: "General",
            icon: Settings02Icon,
            content: <RoleDetails role={role} builtIn={builtIn} />,
          },
        ]}
      />
    </AdminPage>
  )
}
