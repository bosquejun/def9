import {
  AdminPage,
  AdminPageSkeleton,
  ModuleLink,
  usePermission,
  useTenant,
} from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { SkeletonButton, SkeletonField } from "@def9/ui/components/skeleton"
import { Suspense, useState } from "react"

import {
  contract,
  permissions,
  type OrganizationForOwner,
} from "../contract.ts"
import { CreateOrganizationForm } from "./create-form.tsx"
import { InviteLink } from "./invite-link.tsx"
import { useLoadedRules } from "./rules.ts"

const title = "New organization"

/** Staff come from the list of every organization. Others have no list. */
function useList() {
  const { staff } = useTenant()
  const browse = usePermission(contract, permissions.organizations.read)
  return staff && browse
    ? { to: "/all", label: "All organizations" }
    : undefined
}

export default function NewOrganization() {
  const list = useList()
  return (
    <Suspense
      fallback={
        <AdminPageSkeleton title={title} width="narrow" back={list}>
          <div className="grid max-w-lg gap-space-large">
            <SkeletonField label="Name" />
            <SkeletonField label="Web address" />
            <SkeletonButton className="w-36" />
          </div>
        </AdminPageSkeleton>
      }
    >
      <Create />
    </Suspense>
  )
}

function Create() {
  const list = useList()
  const { canCreate, canCreateForOthers } = useLoadedRules()
  const [created, setCreated] = useState<OrganizationForOwner>()

  if (created) return <Handover created={created} />
  if (!canCreate) {
    return (
      <AdminPage
        title={title}
        width="narrow"
        back={list}
        description="Only the people who run this app can create one. Ask them for yours."
      >
        {null}
      </AdminPage>
    )
  }
  return (
    <AdminPage
      title={title}
      width="narrow"
      back={list}
      description={
        canCreateForOthers
          ? "Its owner gets full access to everything in it, and can invite others."
          : "You become its owner, with full access to everything in it, and can invite others."
      }
    >
      <div className="max-w-lg">
        <CreateOrganizationForm
          onCreatedForOwner={canCreateForOthers ? setCreated : undefined}
        >
          {list ? (
            <ModuleLink
              to={list.to}
              className={buttonVariants({ variant: "ghost" })}
            >
              Cancel
            </ModuleLink>
          ) : null}
        </CreateOrganizationForm>
      </div>
    </AdminPage>
  )
}

/** The way in for the owner of an organization that was made for them. */
function Handover({
  created: { organization, ownerInvite },
}: {
  created: OrganizationForOwner
}) {
  const list = useList()
  return (
    <AdminPage
      title={`${organization.name} is ready`}
      width="narrow"
      back={list}
      description="It has no members yet. Whoever joins with this link becomes its owner, with full access to everything in it, so send it only to them."
    >
      <InviteLink title="Send this link to its owner" invite={ownerInvite} />
      {list ? (
        <ModuleLink
          to="/all/$id"
          params={{ id: organization.id }}
          className={buttonVariants({
            variant: "outline",
            className: "justify-self-start",
          })}
        >
          View organization
        </ModuleLink>
      ) : null}
    </AdminPage>
  )
}
