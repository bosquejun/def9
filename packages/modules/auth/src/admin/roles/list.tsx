import { AdminPage, ModuleLink, useModule } from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { PlusSignIcon } from "@hugeicons/core-free-icons"
import { useQuery, useSuspenseQuery } from "@tanstack/react-query"

import { contract } from "../../contract.ts"
import { systemAdminRole } from "../../roles.ts"
import { formatDate } from "./format.ts"

/** The roles people can hold, and the way to add one. */
export default function RolesSettings() {
  const { q } = useModule(contract)
  const { data: roles } = useSuspenseQuery(
    q.roles.list.queryOptions({ limit: 100 })
  )
  const { data: installed } = useSuspenseQuery(
    q.listPermissions.queryOptions({})
  )

  return (
    <AdminPage
      width="narrow"
      title="Roles"
      description="A role is a set of permissions. People get everything their roles grant."
      actions={
        <ModuleLink to="/roles/new" className={buttonVariants()}>
          <Icon icon={PlusSignIcon} data-icon="inline-start" />
          New role
        </ModuleLink>
      }
    >
      <Table>
        <TableHeader>
          <TableRow className="hover:bg-transparent">
            <TableHead>Name</TableHead>
            <TableHead className="w-32 text-right">Permissions</TableHead>
            <TableHead className="hidden w-36 text-right sm:table-cell">
              Added
            </TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {roles.data.map(({ id, name, createdAt }) => (
            <TableRow key={id}>
              <TableCell className="wrap-anywhere whitespace-normal">
                <ModuleLink
                  to="/roles/$id"
                  params={{ id }}
                  className="font-medium underline-offset-4 hover:underline"
                >
                  {name}
                </ModuleLink>
                {id === systemAdminRole.id ? (
                  <span className="ml-space-small text-xs text-muted-foreground">
                    Built in
                  </span>
                ) : null}
              </TableCell>
              <TableCell className="text-right text-muted-foreground tabular-nums">
                <GrantCount id={id} total={installed.length} />
              </TableCell>
              <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                {formatDate(createdAt)}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
      {roles.meta.pagination.hasMore ? (
        <p className="text-sm text-muted-foreground">
          Showing the first 100 roles.
        </p>
      ) : null}
    </AdminPage>
  )
}

/** How many of the installed permissions a role grants. */
function GrantCount({ id, total }: { id: string; total: number }) {
  const { q } = useModule(contract)
  const { data } = useQuery(q.getRolePermissions.queryOptions({ id }))
  if (!data) return <span aria-label="Loading">–</span>
  return (
    <>
      <span className="text-foreground">{data.permissions.length}</span> of{" "}
      {total}
    </>
  )
}
