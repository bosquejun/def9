import {
  AdminPage,
  ModuleLink,
  PageTabs,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  GridTableIcon,
  LeftToRightListBulletIcon,
  PlusSignIcon,
} from "@hugeicons/core-free-icons"
import { useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../../contract.ts"
import { isBuiltInRole } from "../../roles.ts"
import { sortRoles, useRoleGrants } from "./access.ts"
import { RoleMatrix } from "./matrix.tsx"
import { RoleTable } from "./role-table.tsx"
import { RolesSkeleton } from "./skeletons.tsx"

/** Inside an organization, the page is about the roles that belong to it. */
function usePage() {
  const { id } = useTenant()
  return {
    title: "Roles",
    description:
      id === null
        ? "A role is a set of permissions. People get everything their roles grant."
        : "A role is a set of permissions for members and API keys. Roles you add here exist only in this organization.",
  }
}

const tabs = {
  list: { value: "list", label: "All roles", icon: LeftToRightListBulletIcon },
  compare: { value: "compare", label: "Compare", icon: GridTableIcon },
}

/**
 * The roles people can hold, listed or compared side by side, and the way to
 * add one.
 */
export default function RolesSettings() {
  const page = usePage()
  return (
    <Suspense fallback={<RolesSkeleton {...page} tabs={Object.values(tabs)} />}>
      <Roles />
    </Suspense>
  )
}

function Roles() {
  const page = usePage()
  const { q } = useModule(contract)
  const { data: list } = useSuspenseQuery(
    q.roles.list.queryOptions({ limit: 100 })
  )
  const { data: installed } = useSuspenseQuery(
    q.listPermissions.queryOptions({})
  )
  const roles = sortRoles(list.data)
  const grants = useRoleGrants(roles)

  return (
    <AdminPage
      {...page}
      actions={
        <ModuleLink to="/roles/new" className={buttonVariants()}>
          <Icon icon={PlusSignIcon} data-icon="inline-start" />
          New role
        </ModuleLink>
      }
    >
      <PageTabs
        label="Roles"
        orientation="horizontal"
        tabs={[
          {
            ...tabs.list,
            content: (
              <>
                <RoleTable
                  roles={roles}
                  grants={grants}
                  installed={installed}
                />
                {roles.every(({ id }) => isBuiltInRole(id)) ? (
                  <p className="max-w-prose text-pretty text-muted-foreground">
                    Only built-in roles exist. Add a role for each job people do
                    here, such as support, and give it just what that job needs.
                  </p>
                ) : null}
              </>
            ),
          },
          {
            ...tabs.compare,
            content: (
              <RoleMatrix roles={roles} grants={grants} installed={installed} />
            ),
          },
        ]}
      />
      {list.meta.pagination.hasMore ? (
        <p className="text-sm text-muted-foreground">
          Showing the first 100 roles.
        </p>
      ) : null}
    </AdminPage>
  )
}
