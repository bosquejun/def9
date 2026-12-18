import { AdminPage, submitErrors, TextField, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { contract } from "../contract.ts"

/** A settings page where the signed-in person replaces their password. */
export default function PasswordSettings() {
  const { api, q } = useModule(contract)
  const [changed, setChanged] = useState(false)
  const change = useMutation({
    ...q.changePassword.mutationOptions({ invalidate: false }),
    // The cache would otherwise keep both passwords for minutes.
    gcTime: 0,
  })
  const form = useForm({
    defaultValues: { currentPassword: "", newPassword: "" },
    validators: {
      onSubmit: api.changePassword.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => change.mutateAsync(value)),
    },
    onSubmit: () => {
      form.reset()
      setChanged(true)
    },
  })

  return (
    <AdminPage
      title="Password"
      width="narrow"
      description="Changing it signs you out everywhere else. This browser stays signed in."
    >
      <form
        noValidate
        className="grid max-w-sm gap-space-medium"
        onSubmit={(event) => {
          event.preventDefault()
          setChanged(false)
          void form.handleSubmit()
        }}
      >
        <form.Field name="currentPassword">
          {(field) => (
            <TextField
              field={field}
              label="Current password"
              type="password"
              autoComplete="current-password"
            />
          )}
        </form.Field>
        <form.Field name="newPassword">
          {(field) => (
            <TextField
              field={field}
              label="New password"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
        {changed ? (
          <p role="status" className="text-sm text-muted-foreground">
            Password changed. Other sessions are signed out.
          </p>
        ) : null}
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button
              type="submit"
              disabled={submitting}
              className="justify-self-start"
            >
              {submitting ? "Changing…" : "Change password"}
            </Button>
          )}
        </form.Subscribe>
      </form>
    </AdminPage>
  )
}
