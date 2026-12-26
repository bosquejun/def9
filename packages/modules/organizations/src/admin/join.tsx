import {
  AdminPage,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Alert, AlertDescription, AlertTitle } from "@def9/ui/components/alert"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Loader } from "@def9/ui/components/loader"
import { useForm } from "@tanstack/react-form"
import { useMutation, useSuspenseQuery } from "@tanstack/react-query"
import { Suspense } from "react"

import { contract } from "../contract.ts"
import { InvitedTo } from "./invited-to.tsx"
import { inviteInAddress, useInvite } from "./invite.ts"

/** Joins the organization of an invite, and opens it. */
function useAccept() {
  const { q } = useModule(contract)
  const { open } = useTenant()
  return useMutation({
    // Opening it loads everything again, and the used invite has no preview.
    ...q.acceptInvite.mutationOptions({ invalidate: false }),
    // The code works once, so the cache has no use for it.
    gcTime: 0,
    onSuccess: ({ slug }) => open(slug),
  })
}

/** Shows what an invite is for, to join it or go on without it. */
export function JoinWithInvite({ token }: { token: string }) {
  const { q } = useModule(contract)
  const { open } = useTenant()
  const invite = useInvite(token)
  const { data: mine } = useSuspenseQuery(q.listOrganizations.queryOptions({}))
  const accept = useAccept()

  if (!invite) {
    return (
      <>
        <Alert severity="error">
          <AlertTitle>This invite doesn’t work</AlertTitle>
          <AlertDescription>
            It was used or revoked, or it has expired. Ask for a new one.
          </AlertDescription>
        </Alert>
        <Button
          variant="outline"
          className="justify-self-start"
          onClick={() => open(null)}
        >
          Continue without it
        </Button>
      </>
    )
  }

  const { organization, asOwner } = invite
  // Joining again changes nothing, but would use up the invite.
  if (mine.some(({ slug }) => slug === organization.slug)) {
    return (
      <>
        <InvitedTo organization={organization}>
          You’re already in it. The invite still works for someone else.
        </InvitedTo>
        <Button
          className="justify-self-start"
          onClick={() => open(organization.slug)}
        >
          Open organization
        </Button>
      </>
    )
  }
  return (
    <>
      <InvitedTo organization={organization}>
        {asOwner
          ? "You become its owner, with full access to everything in it."
          : "You become a member of it."}
      </InvitedTo>
      <FormMessage error={accept.error?.message} />
      <Button
        className="justify-self-start"
        disabled={accept.isPending || accept.isSuccess}
        onClick={() => accept.mutate({ token })}
      >
        {accept.isPending || accept.isSuccess ? "Joining…" : "Join"}
      </Button>
    </>
  )
}

/** Joins with a code that someone types, without a link. */
function InviteCodeForm() {
  const { api } = useModule(contract)
  const accept = useAccept()
  const form = useForm({
    defaultValues: { token: "" },
    validators: {
      onSubmit: api.acceptInvite.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => accept.mutateAsync(value)),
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

export const joinTitle = "Join an organization"
export const joinDescription = "An invite is for one person, and works once."

export default function JoinOrganization() {
  const token = inviteInAddress()
  return (
    <AdminPage title={joinTitle} width="narrow" description={joinDescription}>
      <div className="grid max-w-sm gap-space-large">
        {token ? (
          <Suspense fallback={<Loader label="Loading the invite…" />}>
            <JoinWithInvite token={token} />
          </Suspense>
        ) : (
          <InviteCodeForm />
        )}
      </div>
    </AdminPage>
  )
}
