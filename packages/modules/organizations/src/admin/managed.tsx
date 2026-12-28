import {
  AdminPage,
  AdminPageSkeleton,
  ConfirmDialog,
  TenantAvatar,
  useModule,
  useModuleNavigate,
  useModuleParams,
  usePermission,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Separator } from "@def9/ui/components/separator"
import { SkeletonButton, SkeletonField } from "@def9/ui/components/skeleton"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, type ReactNode } from "react"

import {
  contract,
  permissions,
  type ManagedOrganization as Managed,
} from "../contract.ts"
import { DetailsForm } from "./details-form.tsx"
import { addressOf } from "./format.ts"
import { InviteLink } from "./invite-link.tsx"
import { logoHint } from "./logo-field.tsx"

const back = { to: "/all", label: "All organizations" }

/**
 * One organization as whoever runs the app manages it. Its members and data
 * are its own, so nothing here opens it.
 */
export default function ManagedOrganization() {
  return (
    <Suspense
      fallback={
        <AdminPageSkeleton title="Organization" width="narrow" back={back}>
          <div className="grid max-w-lg gap-space-large">
            <SkeletonField label="Name" />
            <SkeletonField label="Logo" hint={logoHint} />
            <SkeletonField label="Web address" />
            <SkeletonButton className="w-14" />
          </div>
        </AdminPageSkeleton>
      }
    >
      <Manage />
    </Suspense>
  )
}

function Manage() {
  const { id } = useModuleParams<"id">()
  const { q } = useModule(contract)
  const { home } = useTenant()
  const { data: organization } = useSuspenseQuery(
    q.getOrganizationById.queryOptions({ id })
  )
  const canUpdate = usePermission(contract, permissions.organizations.update)
  const canInvite = usePermission(contract, permissions.organizations.create)
  const canRemove = usePermission(contract, permissions.organizations.remove)
  const update = useMutation(q.updateOrganizationById.mutationOptions())
  // The default one holds the app's earlier data, so its owner adopts it.
  const needsOwner = !organization.hasOwner && organization.id !== "default"

  return (
    <AdminPage
      title={organization.name}
      width="narrow"
      back={back}
      description="Its members, roles and data are visible only inside it."
    >
      <div className="grid gap-space-xlarge">
        {canUpdate ? (
          <DetailsForm
            key={organization.id}
            organization={organization}
            save={(changes) => update.mutateAsync({ id, ...changes })}
          />
        ) : (
          <div className="flex items-center gap-space-medium">
            <TenantAvatar {...organization} size="lg" />
            <span className="text-sm wrap-anywhere text-muted-foreground">
              {addressOf(home, organization.slug)}
            </span>
          </div>
        )}
        {canInvite && needsOwner ? (
          <Section
            id="owner"
            title="Waiting for its owner"
            about="Nobody has joined as its owner yet. A new link replaces the one you sent before, and whoever joins with it becomes the owner."
          >
            <OwnerLink id={organization.id} />
          </Section>
        ) : null}
        {canRemove ? (
          <Section
            id="remove"
            title="Remove"
            about="Everyone in it loses access straight away."
          >
            <Remove organization={organization} />
          </Section>
        ) : null}
      </div>
    </AdminPage>
  )
}

function Section({
  id,
  title,
  about,
  children,
}: {
  id: string
  title: string
  about: string
  children: ReactNode
}) {
  return (
    <>
      <Separator />
      <section className="grid gap-space-medium" aria-labelledby={id}>
        <div className="grid gap-space-xsmall">
          <h2 id={id} className="font-medium">
            {title}
          </h2>
          <p className="text-sm text-pretty text-muted-foreground">{about}</p>
        </div>
        {children}
      </section>
    </>
  )
}

function OwnerLink({ id }: { id: string }) {
  const { q } = useModule(contract)
  const invite = useMutation(q.createOwnerInvite.mutationOptions())
  if (invite.data) {
    return (
      <InviteLink title="Send this link to its owner" invite={invite.data} />
    )
  }
  return (
    <>
      <FormMessage error={invite.error} />
      <Button
        variant="outline"
        className="justify-self-start"
        disabled={invite.isPending}
        onClick={() => invite.mutate({ id })}
      >
        {invite.isPending ? "Creating…" : "Create owner link"}
      </Button>
    </>
  )
}

function Remove({ organization }: { organization: Managed }) {
  const { q } = useModule(contract)
  const navigate = useModuleNavigate("pages")
  const remove = useMutation(q.removeOrganizationById.mutationOptions())
  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" className="justify-self-start">
          Remove organization
        </Button>
      }
      title={`Remove ${organization.name}?`}
      description="Its members and invites are deleted. Other modules may retain their records. This can’t be undone."
      confirmLabel="Remove organization"
      pendingLabel="Removing…"
      onConfirm={async () => {
        await remove.mutateAsync({ id: organization.id })
        await navigate("/all")
      }}
    />
  )
}
