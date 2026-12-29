import { ConfirmDialog, useModule, usePermission } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"
import { contract, permissions } from "../contract.ts"
import { isAutomaticRole } from "../roles.ts"
import { everyoneIn } from "./roles/access.ts"

export function UserDetails({ id }: { id: string }) {
  const roles = usePermission(contract, permissions.roles.manage)
  const reset = usePermission(contract, permissions.users.update)
  return (
    <>
      {roles && (
        <Suspense fallback={<AssignmentsSkeleton />}>
          <Assignments id={id} />
        </Suspense>
      )}
      {reset && <Reset id={id} />}
    </>
  )
}

function AssignmentsSkeleton() {
  return (
    <SkeletonGroup label="Loading roles…">
      <section className="grid gap-space-small">
        <h2 className="text-sm font-medium">Global roles</h2>
        <ul className="divide-y border-y">
          {["w-28", "w-20", "w-24"].map((width) => (
            <li
              key={width}
              className="flex items-center justify-between gap-space-medium py-space-small text-sm"
            >
              <SkeletonText className={width} />
              <SkeletonButton size="sm" className="w-14" />
            </li>
          ))}
        </ul>
      </section>
    </SkeletonGroup>
  )
}

function Assignments({ id }: { id: string }) {
  const { q } = useModule(contract)
  const { data: roles } = useSuspenseQuery(q.listRoleNames.queryOptions({}))
  const { data: held } = useSuspenseQuery(q.listUserRoles.queryOptions({ id }))
  const assign = useMutation(q.assignRole.mutationOptions())
  const remove = useMutation(q.removeRole.mutationOptions())
  return (
    <section className="grid gap-space-small">
      <h2 className="text-sm font-medium">Global roles</h2>
      <ul className="divide-y border-y">
        {held
          .filter((role) => isAutomaticRole(role.id))
          .map((role) => (
            <li
              className="flex items-center justify-between gap-space-medium py-space-small text-sm"
              key={role.id}
            >
              <span className="wrap-anywhere">{role.name}</span>
              <span className="text-muted-foreground">
                {everyoneIn(role.id)}
              </span>
            </li>
          ))}
        {roles.map((role) => {
          const has = held.some((item) => item.id === role.id)
          const action = has ? "Remove" : "Assign"
          return (
            <li
              className="flex items-center justify-between gap-space-medium py-space-small text-sm"
              key={role.id}
            >
              <span className="wrap-anywhere">{role.name}</span>
              <ConfirmDialog
                title={action + " " + role.name + "?"}
                description={
                  "This changes permissions across the app for " + id + "."
                }
                trigger={
                  <Button
                    variant={has ? "destructive" : "outline"}
                    size="sm"
                    disabled={assign.isPending || remove.isPending}
                  >
                    {action}
                  </Button>
                }
                confirmLabel={action + " role"}
                pendingLabel="Saving…"
                onConfirm={() =>
                  (has ? remove : assign).mutateAsync({
                    userId: id,
                    roleId: role.id,
                  })
                }
              />
            </li>
          )
        })}
      </ul>
    </section>
  )
}

function Reset({ id }: { id: string }) {
  const { api } = useModule(contract)
  const [token, setToken] = useState("")
  return (
    <section className="grid justify-items-start gap-space-small">
      <h2 className="text-sm font-medium">Password recovery</h2>
      {token ? (
        <>
          <p className="text-sm">
            Share this one-time token privately with the verified account owner.
            It expires in one hour.
          </p>
          <code className="max-w-full break-all select-all">{token}</code>
          <Button variant="outline" onClick={() => setToken("")}>
            Dismiss token
          </Button>
        </>
      ) : (
        <ConfirmDialog
          trigger={<Button variant="outline">Issue reset token</Button>}
          title="Issue a password reset token?"
          description="This replaces any previous reset token for this user."
          confirmLabel="Issue token"
          pendingLabel="Issuing…"
          onConfirm={async () => {
            const result = await api.createResetToken({ userId: id })
            setToken(result.data.token)
          }}
        />
      )}
    </section>
  )
}
