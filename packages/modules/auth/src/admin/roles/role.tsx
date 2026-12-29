import {
  AdminPage,
  PageTabs,
  useModule,
  useModuleParams,
  useTenant,
} from "@def9/admin-kit"
import { EmptyState } from "@def9/ui/components/empty-state"
import {
  CheckListIcon,
  Settings02Icon,
  ShieldKeyIcon,
  UserMultiple02Icon,
} from "@hugeicons/core-free-icons"
import {
  useInfiniteQuery,
  usePrefetchQuery,
  useSuspenseQuery,
} from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../../contract.ts"
import {
  authenticatedRole,
  isAutomaticRole,
  ownerRole,
  publicRole,
  systemAdminRole,
} from "../../roles.ts"
import { fixedReason, permissionsFor } from "./access.ts"
import { RoleDetails } from "./details.tsx"
import { RoleMembers } from "./members.tsx"
import { PermissionEditor } from "./permissions.tsx"
import { RoleMembersSkeleton, RoleSkeleton } from "./skeletons.tsx"

const back = { to: "/roles", label: "Roles" }

const tabs = {
  permissions: {
    value: "permissions",
    label: "Permissions",
    icon: CheckListIcon,
  },
  people: { value: "people", label: "People", icon: UserMultiple02Icon },
  general: { value: "general", label: "General", icon: Settings02Icon },
}

/**
 * One role, in tabs across the full width: the permissions it grants, who
 * holds it, and its name and removal under General. The People tab shows its
 * count, so who a change reaches is known from the Permissions tab too.
 */
export default function RoleSettings() {
  const { id: tenant } = useTenant()
  const { id } = useModuleParams<"id">()
  const shown = Object.values(tabs).filter(
    (tab) => (tenant === null && !isAutomaticRole(id)) || tab !== tabs.people
  )
  return (
    <Suspense fallback={<RoleSkeleton back={back} tabs={shown} />}>
      <Role />
    </Suspense>
  )
}

function Role() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const { id: tenant } = useTenant()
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
    // An organization's Members page has who holds its roles.
    {
      ...q.listRoleMembers.infiniteQueryOptions({ id, limit: 20 }),
      enabled: tenant === null && !isAutomaticRole(id),
    }
  )
  const { data: role } = useSuspenseQuery(queries.role)
  const { data: installed } = useSuspenseQuery(queries.installed)
  const { data: granted } = useSuspenseQuery(queries.granted)
  const isAdmin = role.id === systemAdminRole.id
  const isOwner = role.id === ownerRole.id
  const grantable = permissionsFor(role.id, installed, granted.permissions)
  const fixed = fixedReason(id, granted.permissions, installed, tenant)
  const people = members.data?.pages.flatMap((page) => page.data).length

  return (
    <AdminPage
      back={back}
      title={role.name}
      description={
        isAdmin
          ? "The first admin holds this role. It gets each new permission an installed module declares."
          : isOwner
            ? "Owners hold this role inside their organization, and nowhere else. It gets each new permission that counts there."
            : role.id === publicRole.id
              ? "Everyone has this role, visitors included. It can only grant permissions that a module marked as safe for visitors."
              : role.id === authenticatedRole.id
                ? "Everyone signed in has this role, but API keys don\u2019t. It can\u2019t grant permissions of Auth or the admin."
                : tenant === null
                  ? "People who hold this role get every permission it grants."
                  : "Members with this role get every permission it grants. Give it to someone under Members."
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
            ...tabs.permissions,
            meta: granted.permissions.length,
            content: grantable.length ? (
              <PermissionEditor
                key={role.id}
                roleId={role.id}
                installed={grantable}
                granted={granted.permissions}
                keepsAccess={isAdmin}
                fixed={fixed}
              />
            ) : (
              <EmptyState
                layout="page"
                icon={ShieldKeyIcon}
                heading={<h3>Nothing to grant yet</h3>}
              >
                {role.id === publicRole.id
                  ? "No installed module has marked a permission as safe for visitors. Visitors can still use whatever a module made public."
                  : "No installed module has a permission that this role can grant."}
              </EmptyState>
            ),
          },
          // Whoever holds it is on their organization's Members page.
          ...(isOwner || isAutomaticRole(role.id) || tenant !== null
            ? []
            : [
                {
                  ...tabs.people,
                  meta:
                    people === undefined
                      ? undefined
                      : `${people}${members.hasNextPage ? "+" : ""}`,
                  content: (
                    <Suspense fallback={<RoleMembersSkeleton />}>
                      <RoleMembers roleId={role.id} />
                    </Suspense>
                  ),
                },
              ]),
          {
            ...tabs.general,
            content: <RoleDetails role={role} fixed={fixed} />,
          },
        ]}
      />
    </AdminPage>
  )
}
