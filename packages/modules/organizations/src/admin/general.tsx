import {
  usePermission,
  AdminPage,
  ConfirmDialog,
  TenantAvatar,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import {
  Skeleton,
  SkeletonButton,
  SkeletonField,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { Separator } from "@def9/ui/components/separator"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract, permissions, type Organization } from "../contract.ts"
import { addressOf } from "./format.ts"
import { DetailsForm } from "./details-form.tsx"
import { logoHint } from "./logo-field.tsx"

/** What people know the open organization by, and the ways to leave or remove it. */
export default function GeneralSettings() {
  return (
    <AdminPage title="General" width="narrow">
      <Suspense fallback={<GeneralSkeleton />}>
        <General />
      </Suspense>
    </AdminPage>
  )
}

const about =
  "An organization always keeps one owner, so its last owner removes it instead of leaving."

function GeneralSkeleton() {
  const manage = usePermission(
    contract,
    permissions.organization.manage,
    "current"
  )
  return (
    <SkeletonGroup label="Loading the organization…">
      <div className="grid gap-space-xlarge">
        {manage ? (
          <div className="grid max-w-lg gap-space-large">
            <SkeletonField label="Name" />
            <SkeletonField label="Logo" hint={logoHint} />
            <SkeletonField label="Web address" />
            <SkeletonButton className="w-14" />
          </div>
        ) : (
          <div className="flex items-center gap-space-medium">
            <Skeleton className="size-10" />
            <SkeletonText className="w-40" />
          </div>
        )}
        <Separator />
        <div className="grid gap-space-medium">
          <div className="grid gap-space-xsmall">
            <h2 className="font-medium">
              {manage ? "Leave or remove" : "Membership"}
            </h2>
            <p className="text-sm text-pretty text-muted-foreground">{about}</p>
          </div>
          <div className="flex flex-wrap gap-space-small">
            <SkeletonButton className="w-16" />
            {manage ? <SkeletonButton className="w-38" /> : null}
          </div>
        </div>
      </div>
    </SkeletonGroup>
  )
}

function General() {
  const { q } = useModule(contract)
  const { data: organization } = useSuspenseQuery(
    q.getOrganization.queryOptions({})
  )
  const manage = usePermission(
    contract,
    permissions.organization.manage,
    "current"
  )
  const { open } = useTenant()
  const update = useMutation(q.updateOrganization.mutationOptions())
  const leave = useMutation(q.leaveOrganization.mutationOptions())
  const remove = useMutation(q.removeOrganization.mutationOptions())

  return (
    <div className="grid gap-space-xlarge">
      {manage ? (
        <DetailsForm organization={organization} save={update.mutateAsync} />
      ) : (
        <Details organization={organization} />
      )}
      <Separator />
      <section className="grid gap-space-medium" aria-labelledby="leave">
        <div className="grid gap-space-xsmall">
          <h2 id="leave" className="font-medium">
            {manage ? "Leave or remove" : "Membership"}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{about}</p>
        </div>
        <div className="flex flex-wrap gap-space-small">
          {organization.roleId === null ? null : (
            <ConfirmDialog
              trigger={<Button variant="destructive">Leave</Button>}
              title={`Leave ${organization.name}?`}
              description="You lose access to it straight away. Someone in it can invite you back."
              confirmLabel="Leave"
              pendingLabel="Leaving…"
              onConfirm={() => leave.mutateAsync({}).then(() => open(null))}
            />
          )}
          {manage && (
            <ConfirmDialog
              trigger={
                <Button variant="destructive">Remove organization</Button>
              }
              title={`Remove ${organization.name}?`}
              description="Its members and invites are deleted. Other modules may retain their records. This can’t be undone."
              confirmLabel="Remove organization"
              pendingLabel="Removing…"
              onConfirm={() => remove.mutateAsync({}).then(() => open(null))}
            />
          )}
        </div>
      </section>
    </div>
  )
}

function Details({ organization }: { organization: Organization }) {
  const { home } = useTenant()
  return (
    <div className="flex items-center gap-space-medium">
      <TenantAvatar {...organization} size="lg" />
      <div className="grid min-w-0 text-sm wrap-anywhere">
        <span className="font-medium">{organization.name}</span>
        <span className="text-muted-foreground">
          {addressOf(home, organization.slug)}
        </span>
      </div>
    </div>
  )
}
