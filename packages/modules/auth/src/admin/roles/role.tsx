import {
  AdminPage,
  PageTabs,
  useModule,
  useModuleParams,
} from "@def9/admin-kit"
import { Loader } from "@def9/ui/components/loader"
import {
  CheckListIcon,
  Settings02Icon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import {
  useInfiniteQuery,
  usePrefetchQuery,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../../contract.ts"
import { systemAdminRole } from "../../roles.ts"
import { RoleDetails } from "./details.tsx"
import { RoleMembers } from "./members.tsx"
import { PermissionEditor } from "./permissions.tsx"

/**
 * One role, in tabs across the full width: the permissions it grants, who
 * holds it, and its name and removal under General. The People tab shows its
 * count, so who a change reaches is known from the Permissions tab too.
 */
export default function RoleSettings() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const queries = {
    role: q.roles.get.queryOptions({ id }),
    installed: q.listPermissions.queryOptions({}),
    granted: q.getRolePermissions.queryOptions({ id }),
  }
  // Start them all at once rather than one after another. The members load
  // too, for the tab's count and so the tab opens at once.
  usePrefetchQuery(queries.installed)
  usePrefetchQuery(queries.granted)
  const members = useInfiniteQuery(
    q.listRoleMembers.infiniteQueryOptions({ id, limit: 20 })
  )
  const { data: role } = useSuspenseQuery(queries.role)
  const { data: installed } = useSuspenseQuery(queries.installed)
  const { data: granted } = useSuspenseQuery(queries.granted)
  const builtIn = role.id === systemAdminRole.id
  const people = members.data?.pages.flatMap((page) => page.data).length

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
        // Three tabs fit across the top. The content keeps a reading width,
        // so each permission stays close to its name at the right.
        orientation="horizontal"
        width="narrow"
        tabs={[
          {
            value: "permissions",
            label: "Permissions",
            meta: granted.permissions.length,
            icon: CheckListIcon,
            content: (
              <PermissionEditor
                // Saved grants from elsewhere start the editor over.
                key={granted.permissions.join(" ")}
                roleId={role.id}
                installed={installed}
                granted={granted.permissions}
                builtIn={builtIn}
              />
            ),
          },
          {
            value: "people",
            label: "People",
            meta:
              people === undefined
                ? undefined
                : `${people}${members.hasNextPage ? "+" : ""}`,
            icon: UserMultiple02Icon,
            content: (
              <Suspense fallback={<Loader label="Loading people…" />}>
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
