import { useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@def9/ui/components/table"
import { UserAdd01Icon } from "@hugeicons/core-free-icons"
import {
  useMutation,
  useQuery,
  useSuspenseInfiniteQuery,
} from "@tanstack/react-query"
import { useId, useState } from "react"

import { contract } from "../../contract.ts"
import { formatDate } from "./format.ts"

type Member = { id: string; email: string; name: string | null }

/** Who holds a role, with a way to give it to someone else or take it away. */
export function RoleMembers({ roleId }: { roleId: string }) {
  const { q } = useModule(contract)
  const { data, hasNextPage, fetchNextPage, isFetchingNextPage, error } =
    useSuspenseInfiniteQuery(
      q.listRoleMembers.infiniteQueryOptions({ id: roleId, limit: 20 })
    )
  const members = data.pages.flatMap((page) => page.data)
  const remove = useMutation(q.removeRole.mutationOptions())
  const removing = remove.isPending ? remove.variables?.userId : undefined

  return (
    <div className="grid gap-space-large">
      <AddMember
        roleId={roleId}
        members={new Set(members.map(({ id }) => id))}
      />
      {members.length ? (
        <Table>
          <TableHeader>
            <TableRow className="hover:bg-transparent">
              <TableHead>Person</TableHead>
              <TableHead className="hidden w-32 text-right sm:table-cell">
                Given
              </TableHead>
              <TableHead className="w-24">
                <span className="sr-only">Actions</span>
              </TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {members.map((member) => (
              <TableRow key={member.id}>
                <TableCell className="wrap-anywhere whitespace-normal">
                  <span className="font-medium">
                    {member.name ?? member.email}
                  </span>
                  {member.name ? (
                    <span className="block text-muted-foreground">
                      {member.email}
                    </span>
                  ) : null}
                </TableCell>
                <TableCell className="hidden text-right text-muted-foreground tabular-nums sm:table-cell">
                  {formatDate(member.assignedAt)}
                </TableCell>
                <TableCell className="text-right">
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={remove.isPending}
                    aria-label={`Remove ${member.name ?? member.email} from the role`}
                    onClick={() => {
                      remove.reset()
                      remove
                        .mutateAsync({ userId: member.id, roleId })
                        .catch(() => {})
                    }}
                  >
                    {removing === member.id ? "Removing…" : "Remove"}
                  </Button>
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p className="text-sm text-muted-foreground">
          Nobody holds this role yet. Add someone above.
        </p>
      )}
      {remove.error || error ? (
        <p role="alert" className="text-sm text-error">
          {(remove.error ?? error)?.message}
        </p>
      ) : null}
      {hasNextPage ? (
        <Button
          variant="outline"
          className="justify-self-center"
          disabled={isFetchingNextPage}
          onClick={() => void fetchNextPage()}
        >
          {isFetchingNextPage ? "Loading…" : "Load more"}
        </Button>
      ) : null}
    </div>
  )
}

/** Picks one of the app's users who doesn't hold the role yet. */
function AddMember({
  roleId,
  members,
}: {
  roleId: string
  members: ReadonlySet<string>
}) {
  const id = useId()
  const { q } = useModule(contract)
  const [userId, setUserId] = useState("")
  const users = useQuery(q.users.list.queryOptions({ limit: 100 }))
  const assign = useMutation(q.assignRole.mutationOptions())
  const candidates: Member[] = (users.data?.data ?? []).filter(
    ({ id }) => !members.has(id)
  )

  return (
    <form
      aria-label="Add member"
      className="grid gap-space-xsmall"
      onSubmit={(event) => {
        event.preventDefault()
        if (!userId) return
        assign
          .mutateAsync({ userId, roleId })
          .then(() => setUserId(""))
          .catch(() => {})
      }}
    >
      <label htmlFor={id} className="text-sm font-medium">
        Add a person
      </label>
      <div className="flex flex-wrap gap-space-small">
        <select
          id={id}
          value={userId}
          disabled={!candidates.length || assign.isPending}
          onChange={(event) => {
            assign.reset()
            setUserId(event.target.value)
          }}
          className="h-8 min-w-0 flex-1 rounded-md border border-input bg-transparent px-space-small text-sm outline-none focus-visible:border-ring focus-visible:ring-2 focus-visible:ring-ring/30 disabled:cursor-not-allowed disabled:opacity-50 sm:max-w-sm dark:bg-input/30"
        >
          <option value="">
            {users.isPending
              ? "Loading people…"
              : candidates.length
                ? "Choose someone"
                : "Everyone already holds it"}
          </option>
          {candidates.map((user) => (
            <option key={user.id} value={user.id}>
              {user.name ? `${user.name} (${user.email})` : user.email}
            </option>
          ))}
        </select>
        <Button type="submit" disabled={!userId || assign.isPending}>
          <Icon icon={UserAdd01Icon} data-icon="inline-start" />
          {assign.isPending ? "Adding…" : "Add"}
        </Button>
      </div>
      {assign.error || users.error ? (
        <p role="alert" className="text-sm text-error">
          {(assign.error ?? users.error)?.message}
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
