import {
  isError,
  submitErrors,
  TextField,
  useModule,
  type SignInProps,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useState } from "react"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"
import { ProviderButtons, useSignInProviders } from "./providers/buttons.tsx"
import { useProviderPage } from "./providers/page.ts"
import { Setup } from "./setup.tsx"

export default function SignIn({ onSignedIn }: SignInProps) {
  const [settingUp, setSettingUp] = useState(false)
  const providers = useSignInProviders()
  return settingUp ? (
    <Setup onSignedIn={onSignedIn} onCancel={() => setSettingUp(false)} />
  ) : (
    <SignInForm
      providers={providers}
      onSignedIn={onSignedIn}
      onSetup={() => setSettingUp(true)}
    />
  )
}

function SignInForm({
  providers,
  onSignedIn,
  onSetup,
}: SignInProps & {
  providers: ReturnType<typeof useSignInProviders>
  onSetup: () => void
}) {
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
  const needsSetup =
    isError(signIn.error, api.signIn, "SETUP_REQUIRED") ||
    isError(page.error, api.startProviderSignIn, "SETUP_REQUIRED")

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
      {needsSetup ? (
        <Button
          variant="link"
          className="h-11 justify-self-start px-0 text-sm"
          onClick={onSetup}
        >
          Create the first admin
        </Button>
      ) : null}
    </div>
  )
}
