import { isError, submitErrors, useModule } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { toast } from "@def9/ui/components/sonner"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"
import { SignInAgain } from "./sign-in-again.tsx"

/** Replaces the signed-in person's password. */
export function ChangePassword() {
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
          <PasswordField
            field={field}
            label="Current password"
            autoComplete="current-password"
          />
        )}
      </form.Field>
      <form.Field name="newPassword">
        {(field) => (
          <PasswordField
            field={field}
            label="New password"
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
  )
}

/** Gives a first password to someone who only signs in with a provider. */
export function SetPassword() {
  const { api, q } = useModule(contract)
  const set = useMutation({ ...q.setPassword.mutationOptions(), gcTime: 0 })
  const form = useForm({
    defaultValues: { password: "" },
    validators: {
      onSubmit: api.setPassword.definition.input,
      onSubmitAsync: ({ value }) => submitErrors(() => set.mutateAsync(value)),
    },
    // The form to change it takes this one's place, so the news can't be here.
    onSubmit: () => void toast.success("Password set"),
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
      <div className="max-w-sm">
        <form.Field name="password">
          {(field) => (
            <PasswordField
              field={field}
              label="New password"
              autoComplete="new-password"
            />
          )}
        </form.Field>
      </div>
      {isError(set.error, api.setPassword, "RECENT_SIGN_IN_REQUIRED") ? (
        <SignInAgain />
      ) : (
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
      )}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button
            type="submit"
            disabled={submitting}
            className="justify-self-start"
          >
            {submitting ? "Setting…" : "Set password"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
