import { isError } from "@def9/client"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { getRouteApi, Link, useRouter } from "@tanstack/react-router"

import { AccountPage } from "@/components/account-page.tsx"
import { ProviderButtons } from "@/components/provider-buttons.tsx"
import { TextField } from "@/components/text-field.tsx"
import { api, session } from "@/lib/api.ts"
import { submitErrors } from "@/lib/submit.ts"

const route = getRouteApi("/sign-in")

export function SignInPage() {
  const router = useRouter()
  const { redirect = "/" } = route.useSearch()
  const signIn = useMutation(session.signIn())
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: {
      onSubmit: api.auth.signIn.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => signIn.mutateAsync(value)),
    },
    onSubmit: () => router.history.push(redirect),
  })
  const needsSetup = isError(signIn.error, api.auth.signIn, "SETUP_REQUIRED")

  return (
    <AccountPage
      title="Sign in"
      description="Use your account on the sample app."
    >
      <form
        noValidate
        className="grid gap-space-medium"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="email">
          {(field) => (
            <TextField
              field={field}
              label="Email"
              type="email"
              autoComplete="username"
              autoFocus
            />
          )}
        </form.Field>
        <form.Field name="password">
          {(field) => (
            <TextField
              field={field}
              label="Password"
              type="password"
              autoComplete="current-password"
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
        <form.Subscribe selector={(state) => state.isSubmitting}>
          {(submitting) => (
            <Button type="submit" disabled={submitting}>
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <ProviderButtons goingTo={redirect} />
      {needsSetup ? (
        <p className="text-sm">
          <Link
            to="/setup"
            className="text-blueprint-hover underline-offset-4 hover:underline"
          >
            Create the first admin
          </Link>
        </p>
      ) : null}
    </AccountPage>
  )
}
