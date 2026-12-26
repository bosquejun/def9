import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { Link, useNavigate } from "@tanstack/react-router"

import { AccountPage } from "@/components/account-page.tsx"
import { TextField } from "@/components/text-field.tsx"
import { api, session } from "@/lib/api.ts"
import { submitErrors } from "@/lib/submit.ts"

const setupInput = api.auth.completeSetup.definition.input.omit({ name: true })

export function SetupPage() {
  const navigate = useNavigate()
  const completeSetup = useMutation(session.completeSetup())
  const form = useForm({
    defaultValues: { token: "", email: "", password: "" },
    validators: {
      onSubmit: setupInput,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => completeSetup.mutateAsync(value)),
    },
    onSubmit: () => navigate({ to: "/" }),
  })

  return (
    <AccountPage
      title="Create the first admin"
      description="This works once, with the token at the end of the setup link the sample app prints when it starts."
    >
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
              field={field}
              label="Email"
              type="email"
              autoComplete="username"
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <TextField
              field={field}
              label="Password"
              type="password"
              autoComplete="new-password"
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {submitting ? "Creating…" : "Create admin"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <p className="text-sm">
        <Link
          to="/sign-in"
          className="text-blueprint-hover underline-offset-4 hover:underline"
        >
          Sign in instead
        </Link>
      </p>
    </AccountPage>
  )
}
