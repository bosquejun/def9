import {
  usePermission,
  AdminPage,
  ConfirmDialog,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import {
  SkeletonButton,
  SkeletonField,
  SkeletonGroup,
  SkeletonText,
} from "@def9/ui/components/skeleton"
import { Separator } from "@def9/ui/components/separator"
import { useForm } from "@tanstack/react-form"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense, useState } from "react"

import { contract, permissions } from "../contract.ts"

/** The open organization's name, and the ways to leave or remove it. */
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
          <div className="grid max-w-sm gap-space-medium">
            <SkeletonField label="Name" />
            <SkeletonButton className="w-14" />
          </div>
        ) : (
          <p>
            <SkeletonText className="w-40" />
          </p>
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
  const leave = useMutation(q.leaveOrganization.mutationOptions())
  const remove = useMutation(q.removeOrganization.mutationOptions())

  return (
    <div className="grid gap-space-xlarge">
      {manage ? (
        <RenameForm name={organization.name} />
      ) : (
        <p>{organization.name}</p>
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

function RenameForm({ name }: { name: string }) {
  const { api, q } = useModule(contract)
  const [saved, setSaved] = useState(false)
  const rename = useMutation(q.renameOrganization.mutationOptions())
  const form = useForm({
    defaultValues: { name },
    validators: {
      onSubmit: api.renameOrganization.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => rename.mutateAsync(value)),
    },
    onSubmit: () => setSaved(true),
  })

  return (
    <form
      noValidate
      className="grid max-w-sm gap-space-medium"
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(false)
        void form.handleSubmit()
      }}
    >
      <form.Field name="name">
        {(field) => (
          <TextField field={field} label="Name" autoComplete="organization" />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button
            type="submit"
            disabled={submitting}
            className="justify-self-start"
          >
            {submitting ? "Saving…" : "Save"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
