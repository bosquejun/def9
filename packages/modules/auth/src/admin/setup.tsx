import {
  submitErrors,
  TextField,
  useModule,
  type SignInProps,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"

const setupInput = contract.operations.completeSetup.input.omit({ name: true })

/** Creates the first system admin, with the one-time token from the app's log. */
export function Setup({
  onSignedIn,
  onCancel,
}: SignInProps & { onCancel: () => void }) {
  const { q } = useModule(contract)
  const completeSetup = useMutation({
    ...q.completeSetup.mutationOptions({ invalidate: false }),
    gcTime: 0,
  })
  const form = useForm({
    defaultValues: { token: "", email: "", password: "" },
    validators: {
      onSubmit: setupInput,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => completeSetup.mutateAsync(value)),
    },
    onSubmit: onSignedIn,
  })

  return (
    <div className="grid gap-space-large">
      <header className="grid gap-space-xsmall">
        <h1 className="text-2xl font-semibold tracking-tight">
          Create the first admin
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          This works once, with the setup token the app logs when it starts.
        </p>
      </header>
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
            <TextField
              className="h-11"
              field={field}
              label="Setup token"
              autoComplete="off"
              spellCheck={false}
              autoFocus
            />
          )}
        </form.Field>
        <form.Field name="email">
          {(field) => (
            <TextField
              className="h-11"
              field={field}
              label="Email"
              type="email"
              autoComplete="username"
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <PasswordField
              className="h-11"
              field={field}
              label="Password"
              autoComplete="new-password"
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button
              className="h-11 text-sm"
              type="submit"
              disabled={submitting}
            >
              {submitting ? "Creating…" : "Create admin"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <Button
        variant="link"
        className="h-11 justify-self-start px-0 text-sm"
        onClick={onCancel}
      >
        Sign in instead
      </Button>
    </div>
  )
}
