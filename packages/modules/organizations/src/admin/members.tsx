import {
  contract as authContract,
  permissions as authPermissions,
} from "@def9/auth/contract"
import {
  usePermission,
  AdminPage,
  ConfirmDialog,
  initials,
  useModule,
} from "@def9/admin-kit"
import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
import { Button } from "@def9/ui/components/button"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import {
  Skeleton,
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { useMutation, useQuery, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract, permissions } from "../contract.ts"
import { formatDate } from "./format.ts"
import { RoleSelect } from "./role-select.tsx"
import { useRoles } from "./roles.ts"

/** Everyone in the open organization, the role each holds there, and a way to remove them. */
export default function Members() {
  return (
    <AdminPage
      title="Members"
      description="What each person may do here comes from the role they hold in this organization."
    >
      <Suspense fallback={<MembersSkeleton />}>
        <MemberTable />
      </Suspense>
    </AdminPage>
  )
}

function Columns() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Person</TableHead>
        <TableHead className="w-56">Role</TableHead>
        <TableHead className="hidden w-40 sm:table-cell">Joined</TableHead>
        <TableHead className="w-28">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function MembersSkeleton() {
  const manage = usePermission(contract, permissions.members.manage, "current")
  return (
    <SkeletonGroup label="Loading members…">
      <Table>
        <Columns />
        <TableBody>
          {["w-28", "w-36", "w-24", "w-32"].map((width) => (
            <TableRow key={width}>
              <TableCell>
                <span className="flex items-center gap-space-small">
                  <Skeleton className="size-8 shrink-0 rounded-full" />
                  <span className="grid min-w-0">
                    <span>
                      <SkeletonText className={width} />
                    </span>
                    <span>
                      <SkeletonText className="w-44" />
                    </span>
                  </span>
                </span>
              </TableCell>
              <TableCell>
                {manage ? (
                  <SkeletonButton className="w-full" />
                ) : (
                  <SkeletonText className="w-20" />
                )}
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <SkeletonText className="w-20" />
              </TableCell>
              <TableCell className="text-right">
                {manage && <SkeletonButton size="sm" className="w-16" />}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SkeletonGroup>
  )
}

/** Keys outlive whoever made them, so say which ones to look at. */
function KeysTheyMade({ userId }: { userId: string }) {
  const { q } = useModule(authContract)
  const { data, error } = useQuery(q.listApiKeys.queryOptions({ limit: 100 }))
  if (error) return <> Check API keys for any they made, which keep working.</>
  if (!data) return null
  const names = data.data
    .filter(({ createdBy }) => createdBy === userId)
    .map(({ name }) => name)
  if (!names.length) return null
  return (
    <span className="mt-space-small block">
      {names.length === 1
        ? "An API key they made keeps working: "
        : "API keys they made keep working: "}
      <span className="font-medium wrap-anywhere text-foreground">
        {names.join(", ")}
      </span>
      . Under API keys, revoke any they still have a copy of.
    </span>
  )
}

function MemberTable() {
  const manage = usePermission(contract, permissions.members.manage, "current")
  const manageKeys = usePermission(
    authContract,
    authPermissions.apiKeys.manage,
    "current"
  )
  const { q } = useModule(contract)
  const { data: members } = useSuspenseQuery(q.listMembers.queryOptions({}))
  const roles = useRoles(members.map(({ roleId }) => roleId))
  const change = useMutation(q.changeMemberRole.mutationOptions())
  const remove = useMutation(q.removeMember.mutationOptions())

  return (
    <div className="grid gap-space-medium">
      <Table>
        <Columns />
        <TableBody>
          {members.map((member) => {
            const label = member.name ?? member.email ?? member.id
            // The API refuses acting on someone with more access.
            const canManage = manage && roles.canManage(member.roleId)
            return (
              <TableRow key={member.id}>
                <TableCell className="whitespace-normal">
                  <span className="flex min-w-0 items-center gap-space-small">
                    <Avatar>
                      <AvatarFallback className="text-xs font-medium">
                        {initials(label)}
                      </AvatarFallback>
                    </Avatar>
                    <span className="grid min-w-0">
                      <span className="truncate font-medium">{label}</span>
                      {member.name && member.email ? (
                        <span className="truncate text-muted-foreground">
                          {member.email}
                        </span>
                      ) : null}
                    </span>
                  </span>
                </TableCell>
                <TableCell>
                  {canManage ? (
                    <RoleSelect
                      roles={roles}
                      label={`Role of ${label}`}
                      value={member.roleId}
                      disabled={change.isPending}
                      className="w-full"
                      onChange={(roleId) => {
                        if (roleId !== member.roleId) {
                          change.mutate({ id: member.id, roleId })
                        }
                      }}
                    />
                  ) : (
                    roles.nameOf(member.roleId)
                  )}
                </TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                  {formatDate(member.joinedAt)}
                </TableCell>
                <TableCell className="text-right">
                  {canManage && (
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="destructive"
                          size="sm"
                          aria-label={`Remove ${label} from the organization`}
                        >
                          Remove
                        </Button>
                      }
                      title={`Remove ${label}?`}
                      description={
                        <>
                          They lose access to this organization from their next
                          request. An invite brings them back.
                          {manageKeys && <KeysTheyMade userId={member.id} />}
                        </>
                      }
                      confirmLabel="Remove"
                      pendingLabel="Removing…"
                      onConfirm={() => remove.mutateAsync({ id: member.id })}
                    />
                  )}
                </TableCell>
              </TableRow>
            )
          })}
        </TableBody>
      </Table>
      {roles.error ? (
        <p role="alert" className="text-sm text-error">
          {roles.error.message}
        </p>
      ) : null}
      {change.error ? (
        <p role="alert" className="text-sm text-error">
          {change.error.message}
        </p>
      ) : null}
    </div>
  )
}
