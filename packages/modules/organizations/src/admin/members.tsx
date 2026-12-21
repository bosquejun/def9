import {
  usePermission,
  AdminPage,
  ConfirmDialog,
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
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"

import { contract, permissions } from "../contract.ts"
import { formatDate, initials } from "./format.ts"
import { RoleSelect } from "./role-select.tsx"
import { useRoles } from "./roles.ts"

/** Everyone in the open organization, the role each holds there, and a way to remove them. */
export default function Members() {
  const manage = usePermission(contract, permissions.members.manage, "current")
  const { q } = useModule(contract)
  const { data: members } = useSuspenseQuery(q.listMembers.queryOptions({}))
  const roles = useRoles(members.map(({ roleId }) => roleId))
  const change = useMutation(q.changeMemberRole.mutationOptions())
  const remove = useMutation(q.removeMember.mutationOptions())

  return (
    <AdminPage
      title="Members"
      description="What each person may do here comes from the role they hold in this organization."
    >
      <div className="grid gap-space-medium">
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Person</TableHead>
              <TableHead className="w-56">Role</TableHead>
              <TableHead className="hidden w-40 sm:table-cell">
                Joined
              </TableHead>
              <TableHead className="w-28">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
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
                        description="They lose access to this organization from their next request. An invite brings them back."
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
    </AdminPage>
  )
}
