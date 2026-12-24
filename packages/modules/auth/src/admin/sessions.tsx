import { AdminPage, ConfirmDialog, useModule } from "@def9/admin-kit"
import { Badge } from "@def9/ui/components/badge"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Icon } from "@def9/ui/components/icon"
import {
  SkeletonButton,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { ComputerIcon, SmartPhone01Icon } from "@hugeicons/core-free-icons"
import { useMutation, useQuery } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { describeDevice, lastSeen } from "./device.ts"
import { formatDate } from "./roles/format.ts"

/** The signed-in person's sessions, where they can sign other devices out. */
export default function SessionsSettings() {
  const { q } = useModule(contract)
  const { data, error, isPending } = useQuery(q.listSessions.queryOptions())
  const revokeOthers = useMutation(q.revokeOtherSessions.mutationOptions())
  const others = data?.filter((session) => !session.current).length ?? 0

  return (
    <AdminPage
      title="Sessions"
      width="narrow"
      description="Where you're signed in. Sign out a device you don't recognize, then change your password."
      actions={
        others ? (
          <ConfirmDialog
            trigger={
              <Button variant="destructive">Sign out other sessions</Button>
            }
            title={
              others === 1
                ? "Sign out the other session?"
                : `Sign out ${others} other sessions?`
            }
            description="Those devices are signed out at once and need the password to sign in again. This browser stays signed in."
            confirmLabel="Sign out"
            pendingLabel="Signing out…"
            onConfirm={() => revokeOthers.mutateAsync({})}
          />
        ) : null
      }
    >
      <div className="grid gap-space-medium">
        <FormMessage error={error?.message} />
        {isPending ? (
          <SessionsSkeleton />
        ) : (
          <ul className={list}>
            {data?.map((session) => (
              <SessionRow key={session.id} session={session} />
            ))}
          </ul>
        )}
      </div>
    </AdminPage>
  )
}

const list = "divide-y divide-border rounded-md border border-border"
const row = "flex items-center gap-space-medium p-space-medium"

/** This browser comes first, without a button to sign it out. */
function SessionsSkeleton() {
  return (
    <SkeletonGroup label="Loading sessions…">
      <ul className={list}>
        {["w-40", "w-36", "w-44"].map((width, index) => (
          <li key={width} className={row}>
            <SkeletonText className="size-5 shrink-0" />
            <div className="grid min-w-0 flex-1 gap-space-xsmall">
              <p>
                <SkeletonText className={width} />
              </p>
              <p className="truncate text-xs">
                <SkeletonText className="w-64" />
              </p>
            </div>
            {index ? <SkeletonButton size="sm" className="w-17" /> : null}
          </li>
        ))}
      </ul>
    </SkeletonGroup>
  )
}

type Session = {
  id: string
  current: boolean
  ip: string | null
  userAgent: string | null
  lastSeenAt: string
  createdAt: string
}

function SessionRow({ session }: { session: Session }) {
  const { q } = useModule(contract)
  const revoke = useMutation(q.revokeSession.mutationOptions())
  const device = describeDevice(session.userAgent)
  const details = [
    session.current ? "This browser" : lastSeen(session.lastSeenAt),
    session.ip,
    `Signed in ${formatDate(session.createdAt)}`,
  ].filter(Boolean)

  return (
    <li className={row}>
      <Icon
        icon={device.mobile ? SmartPhone01Icon : ComputerIcon}
        className="size-5 shrink-0 text-muted-foreground"
      />
      <div className="grid min-w-0 flex-1 gap-space-xsmall">
        <p className="flex flex-wrap items-center gap-space-small font-medium">
          {device.name}
          {session.current ? <Badge variant="success">Current</Badge> : null}
        </p>
        <p className="truncate text-xs text-muted-foreground">
          {details.join(" · ")}
        </p>
      </div>
      {session.current ? null : (
        <ConfirmDialog
          trigger={
            <Button
              variant="destructive"
              size="sm"
              aria-label={`Sign out ${device.name}, ${details.join(", ")}`}
            >
              Sign out
            </Button>
          }
          title={`Sign out ${device.name}?`}
          description="That device is signed out at once and needs the password to sign in again."
          confirmLabel="Sign out"
          pendingLabel="Signing out…"
          onConfirm={() => revoke.mutateAsync({ id: session.id })}
        />
      )}
    </li>
  )
}
