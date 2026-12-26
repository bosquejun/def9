import {
  AdminPage,
  AdminPageSkeleton,
  ModuleLink,
  usePermission,
} from "@def9/admin-kit"
import { buttonVariants } from "@def9/ui/components/button"
import { SkeletonButton, SkeletonField } from "@def9/ui/components/skeleton"
import { Suspense } from "react"

import { contract, permissions } from "../contract.ts"
import { CreateOrganizationForm } from "./create-form.tsx"
import { useExistingData } from "./existing-data.tsx"

const title = "Adopt existing data"
const list = { to: "/all", label: "All organizations" }

/** Turns the data from before organizations into one, owned by the person. */
export default function AdoptExistingData() {
  return (
    <Suspense
      fallback={
        <AdminPageSkeleton title={title} width="narrow" back={list}>
          <div className="grid max-w-lg gap-space-large">
            <SkeletonField label="Name" />
            <SkeletonField label="Web address" />
            <SkeletonButton className="w-28" />
          </div>
        </AdminPageSkeleton>
      }
    >
      <Adopt />
    </Suspense>
  )
}

function Adopt() {
  const waiting = useExistingData()
  const allowed = usePermission(contract, permissions.organizations.adopt)
  if (!waiting || !allowed) {
    return (
      <AdminPage
        title={title}
        width="narrow"
        back={list}
        description={
          waiting
            ? "Your role doesn’t let you adopt it. Ask someone who manages this app."
            : "There’s no data waiting for an owner."
        }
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
      description="The data from before this app had organizations becomes one of them. You become its owner, and can invite others."
    >
      <div className="max-w-lg">
        <CreateOrganizationForm adopt>
          <ModuleLink
            to={list.to}
            className={buttonVariants({ variant: "ghost" })}
          >
            Cancel
          </ModuleLink>
        </CreateOrganizationForm>
      </div>
    </AdminPage>
  )
}
