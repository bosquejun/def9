import { ConfirmDialog, useModule, usePermission } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { EmptyState } from "@def9/ui/components/empty-state"
import { Icon } from "@def9/ui/components/icon"
import { Label } from "@def9/ui/components/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { Avatar, AvatarFallback } from "@def9/ui/components/avatar"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { UserAdd01Icon, UserGroupIcon } from "@hugeicons/core-free-icons"
import {
  useMutation,
  useQuery,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query"
import { useId, useState } from "react"

import { contract, permissions } from "../../contract.ts"
import { formatDate, initials } from "./format.ts"

export type Member = { id: string; email: string; name: string | null }

/**
 * Who holds a role, as the role's People tab: a way to give it to someone
 * across the top, then a table of everyone who holds it, each with a way to
 * take it away.
 */
export function RoleMembers({ roleId }: { roleId: string }) {
  const { q } = useModule(contract)
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useSuspenseInfiniteQuery(
      q.listRoleMembers.infiniteQueryOptions({ id: roleId, limit: 20 })
    )
  const members = data.pages.flatMap((page) => page.data)
  const remove = useMutation(q.removeRole.mutationOptions())
  const canListUsers = usePermission(contract, permissions.users.list)

  return (
    <div className="grid gap-space-large">
      <div className="flex flex-wrap items-center justify-between gap-space-medium">
        <p className="text-pretty text-muted-foreground">
          Everyone here gets what this role grants.
        </p>
        {canListUsers && (
          <AddMember
            roleId={roleId}
            members={new Set(members.map(({ id }) => id))}
          />
        )}
      </div>
      {members.length ? (
        <Table>
          <RoleMembersHeader />
          <TableBody>
            {members.map((member) => {
              const label = member.name ?? member.email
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
                        {member.name ? (
                          <span className="truncate text-muted-foreground">
                            {member.email}
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="hidden text-muted-foreground tabular-nums sm:table-cell">
                    {formatDate(member.assignedAt)}
                  </TableCell>
                  <TableCell className="text-right">
                    <ConfirmDialog
                      trigger={
                        <Button
                          variant="destructive"
                          size="sm"
                          aria-label={`Remove ${label} from this role`}
                        >
                          Remove
                        </Button>
                      }
                      title={`Take this role away from ${label}?`}
                      description="They lose what it grants from their next request. You can give it back here."
                      confirmLabel="Remove"
                      pendingLabel="Removing…"
                      onConfirm={() =>
                        remove.mutateAsync({ userId: member.id, roleId })
                      }
                    />
                  </TableCell>
                </TableRow>
              )
            })}
          </TableBody>
        </Table>
      ) : (
        <EmptyState
          layout="page"
          icon={UserGroupIcon}
          heading={<h3>Nobody holds this role yet</h3>}
        >
          People show here once they’re given it.
        </EmptyState>
      )}
      {error ? (
        <p role="alert" className="text-error">
          {error.message}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Show more"}
        </Button>
      ) : null}
    </div>
  )
}

/** The table's columns, which its skeleton shares. */
export function RoleMembersHeader() {
  return (
    <TableHeader>
      <TableRow className="hover:bg-transparent">
        <TableHead>Person</TableHead>
        <TableHead className="hidden w-40 sm:table-cell">Given</TableHead>
        <TableHead className="w-28">
          <span className="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
  )
}

/** Gives the role to one of the app's users who doesn't hold it yet. */
function AddMember({
  roleId,
  members,
}: {
  roleId: string
  members: ReadonlySet<string>
}) {
  const { q } = useModule(contract)
  const assign = useMutation(q.assignRole.mutationOptions())
  return (
    <PersonPicker
      exclude={members}
      pending={assign.isPending}
      error={assign.error?.message}
      onChange={() => assign.reset()}
      onPick={(person) =>
        assign.mutateAsync({ userId: person.id, roleId }).then(() => {})
      }
    />
  )
}

/**
 * Picks one of the app's users, leaving out those in `exclude`, and hands
 * them to `onPick` when Add is pressed. It clears once `onPick` resolves.
 */
export function PersonPicker({
  exclude,
  pending = false,
  error,
  onChange,
  onPick,
}: {
  exclude: ReadonlySet<string>
  pending?: boolean
  error?: string
  onChange?: () => void
  onPick: (person: Member) => Promise<void> | void
}) {
  const id = useId()
  const { q } = useModule(contract)
  const [userId, setUserId] = useState("")
  const users = useQuery(q.users.list.queryOptions({ limit: 100 }))
  const candidates: Member[] = (users.data?.data ?? []).filter(
    ({ id }) => !exclude.has(id)
  )
  const options = candidates.map((user) => ({
    value: user.id,
    label: user.name ? `${user.name} (${user.email})` : user.email,
  }))
  const message = error ?? users.error?.message

  return (
    <form
      aria-label="Add a person"
      className="grid w-full gap-space-xsmall sm:w-auto"
      onSubmit={(event) => {
        event.preventDefault()
        const person = candidates.find((user) => user.id === userId)
        if (!person) return
        Promise.resolve(onPick(person))
          .then(() => setUserId(""))
          .catch(() => {})
      }}
    >
      <Label htmlFor={id} className="sr-only">
        Give the role to
      </Label>
      <div className="flex gap-space-small">
        <Select
          items={options}
          value={userId || null}
          disabled={!candidates.length || pending}
          onValueChange={(next) => {
            onChange?.()
            setUserId(next ? String(next) : "")
          }}
        >
          <SelectTrigger
            id={id}
            className="min-w-0 flex-1 sm:w-72 sm:flex-none"
          >
            <SelectValue
              placeholder={
                users.isPending
                  ? "Loading people…"
                  : candidates.length
                    ? "Add someone…"
                    : "Everyone already holds it"
              }
            />
          </SelectTrigger>
          <SelectContent>
            {options.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline" disabled={!userId || pending}>
          <Icon icon={UserAdd01Icon} data-icon="inline-start" />
          {pending ? "Adding…" : "Add"}
        </Button>
      </div>
      {message ? (
        <p role="alert" className="text-sm text-error">
          {message}
        </p>
      ) : null}
      {users.data?.meta.pagination.hasMore ? (
        <p className="text-sm text-muted-foreground">
          Showing the first 100 people.
        </p>
      ) : null}
    </form>
  )
}
