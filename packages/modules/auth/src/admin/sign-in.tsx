import {
  submitErrors,
  TextField,
  useModule,
  useTenant,
  type SignInProps,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Loader } from "@def9/ui/components/loader"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useEffect } from "react"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"
import { ProviderButtons, useSignInProviders } from "./providers/buttons.tsx"
import { useProviderPage } from "./providers/page.ts"
import { useNeedsSetup } from "./setup-status.ts"

/** The sign-in form, or the way to setup while the app has no system admin. */
export default function SignIn({ onSignedIn }: SignInProps) {
  const { id } = useModule(contract)
  const { home } = useTenant()
  const needsSetup = useNeedsSetup({ otherwise: false })
  const providers = useSignInProviders()
  useEffect(() => {
    if (needsSetup) window.location.replace(`${home}/${id}/setup`)
  }, [needsSetup, home, id])
  return needsSetup ? (
    <Loader label="Opening setup…" />
  ) : (
    <SignInForm providers={providers} onSignedIn={onSignedIn} />
  )
}

function SignInForm({
  providers,
  onSignedIn,
}: SignInProps & { providers: ReturnType<typeof useSignInProviders> }) {
  const { api, q } = useModule(contract)
  const page = useProviderPage(api.startProviderSignIn)
  const signIn = useMutation({
    ...q.signIn.mutationOptions({ invalidate: false }),
    // The cache would otherwise keep the password for minutes.
    gcTime: 0,
  })
  const form = useForm({
    defaultValues: { email: "", password: "" },
    validators: {
      onSubmit: api.signIn.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => signIn.mutateAsync(value)),
    },
    onSubmit: onSignedIn,
  })

  return (
    <div className="grid gap-space-large">
      <h1 className="text-2xl font-semibold tracking-tight">Sign in</h1>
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
              className="h-11"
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
            <PasswordField
              className="h-11"
              field={field}
              label="Password"
              autoComplete="current-password"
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
              {submitting ? "Signing in…" : "Sign in"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <ProviderButtons providers={providers} page={page} />
    </div>
  )
}
