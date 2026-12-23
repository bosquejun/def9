import {
  AdminPage,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/** The invite code in the address of an invite link, if any. */
export const inviteInAddress = () =>
  new URLSearchParams(window.location.search).get("invite") ?? ""

/** Joins with an invite's code, filled in from the link, and opens the organization. */
export function AcceptInviteForm() {
  const { api, q } = useModule(contract)
  const { open } = useTenant()
  const accept = useMutation({
    ...q.acceptInvite.mutationOptions(),
    // The code works once, so the cache has no use for it.
    gcTime: 0,
  })
  const form = useForm({
    defaultValues: { token: inviteInAddress() },
    validators: {
      onSubmit: api.acceptInvite.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() =>
          accept
            .mutateAsync(value)
            .then((organization) => open(organization.slug))
        ),
    },
  })

  return (
    <form
      noValidate
      className="grid gap-space-medium"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="token">
        {(field) => (
          <TextField field={field} label="Invite code" autoComplete="off" />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button
            type="submit"
            disabled={submitting}
            className="justify-self-start"
          >
            {submitting ? "Joining…" : "Join"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}

export default function JoinOrganization() {
  return (
    <AdminPage
      title="Join an organization"
      width="narrow"
      description="Someone in it sent you an invite. It works once, before it expires."
    >
      <div className="max-w-sm">
        <AcceptInviteForm />
      </div>
    </AdminPage>
  )
}
