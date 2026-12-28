import { AdminPage, ConfirmDialog, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { Label } from "@def9/ui/components/label"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { MailAdd01Icon } from "@hugeicons/core-free-icons"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useId, useState } from "react"

import { contract } from "../contract.ts"
import { formatDate } from "./format.ts"
import { InviteLink } from "./invite-link.tsx"
import { RoleSelect } from "./role-select.tsx"
import { useRoles, type Roles } from "./roles.ts"

/**
 * Invite links into the open organization. A new link shows once, to copy
 * and send. The table lists the ones nobody has used yet.
 */
export default function Invites() {
  return (
    <AdminPage
      title="Invites"
      description="Each link lets one person join with the role you pick. It stops working once used, when it expires, or if its creator can no longer invite people with that role."
    >
      <Suspense fallback={<InvitesSkeleton />}>
        <OpenInvites />
      </Suspense>
    </AdminPage>
  )
}

function Columns() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Role</TableHead>
        <TableHead className="hidden w-40 sm:table-cell">Created</TableHead>
        <TableHead className="w-40">Expires</TableHead>
        <TableHead className="w-28">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

function InvitesSkeleton() {
  return (
    <SkeletonGroup label="Loading invites…">
      <div className="flex flex-wrap items-end gap-space-small">
        <div className="grid gap-space-xsmall">
          <Label>Role</Label>
          <SkeletonButton className="w-64" />
        </div>
        <SkeletonButton className="w-36" />
      </div>
      <Table>
        <Columns />
        <TableBody>
          {["w-24", "w-32", "w-20"].map((width) => (
            <TableRow key={width}>
              <TableCell>
                <SkeletonText className={width} />
              </TableCell>
              <TableCell className="hidden sm:table-cell">
                <SkeletonText className="w-20" />
              </TableCell>
              <TableCell>
                <SkeletonText className="w-20" />
              </TableCell>
              <TableCell className="text-right">
                <SkeletonButton size="sm" className="w-15" />
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </SkeletonGroup>
  )
}

function OpenInvites() {
  const { q } = useModule(contract)
  const { data: invites } = useSuspenseQuery(q.listInvites.queryOptions({}))
  const roles = useRoles(invites.map(({ roleId }) => roleId))
  const revoke = useMutation(q.revokeInvite.mutationOptions())

  return (
    <>
      <NewInvite roles={roles} />
      {invites.length ? (
        <Table>
          <Columns />
          <TableBody>
            {invites.map((invite) => (
              <TableRow key={invite.id}>
                <TableCell className="font-medium">
                  {roles.nameOf(invite.roleId)}
                </TableCell>
                <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                  {formatDate(invite.createdAt)}
                </TableCell>
                <TableCell className="text-muted-foreground tabular-nums">
                  {formatDate(invite.expiresAt)}
                </TableCell>
                <TableCell className="text-right">
                  <ConfirmDialog
                    trigger={
                      <Button
                        variant="destructive"
                        size="sm"
                        aria-label={`Revoke invite that expires ${formatDate(invite.expiresAt)}`}
                      >
                        Revoke
                      </Button>
                    }
                    title="Revoke this invite?"
                    description="Its link stops working. Whoever has it can’t join with it, and you can send a new one."
                    confirmLabel="Revoke"
                    pendingLabel="Revoking…"
                    onConfirm={() => revoke.mutateAsync({ id: invite.id })}
                  />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          layout="page"
          icon={MailAdd01Icon}
          heading={<h2>No open invites</h2>}
        >
          Pick a role and create a link. It shows here until someone uses it.
        </EmptyState>
      )}
    </>
  )
}

/** Picks a role and creates a link, which shows once. */
function NewInvite({ roles }: { roles: Roles }) {
  const id = useId()
  const { q } = useModule(contract)
  const [roleId, setRoleId] = useState<string | null>(null)
  const create = useMutation({ ...q.createInvite.mutationOptions(), gcTime: 0 })

  return (
    <div className="grid gap-space-medium">
      <form
        aria-label="New invite"
        className="flex flex-wrap items-end gap-space-small"
        onSubmit={(event) => {
          event.preventDefault()
          if (roleId) create.mutate({ roleId })
        }}
      >
        <div className="grid gap-space-xsmall">
          <Label htmlFor={id}>Role</Label>
          <RoleSelect
            roles={roles}
            id={id}
            value={roleId}
            onChange={setRoleId}
            className="w-64"
          />
        </div>
        <Button type="submit" disabled={!roleId || create.isPending}>
          <Icon icon={MailAdd01Icon} data-icon="inline-start" />
          {create.isPending ? "Creating…" : "Create invite link"}
        </Button>
      </form>
      {roles.choices.length === 1 ? (
        <p className="max-w-prose text-sm text-pretty text-muted-foreground">
          {roles.choices[0].name} is the only role you can give. Add others
          under Roles, with just the permissions each job needs.
        </p>
      ) : null}
      {roles.error ? (
        <p role="alert" className="text-sm text-error">
          {roles.error.message}
        </p>
      ) : null}
      {create.error ? (
        <p role="alert" className="text-sm text-error">
          {create.error.message}
        </p>
      ) : null}
      {create.data ? (
        <InviteLink
          key={create.data.id}
          title="Send this link to the person you’re inviting"
          invite={create.data}
        />
      ) : null}
    </div>
  )
}
