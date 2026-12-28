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
import { useEffect, useState } from "react"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"
import { ProviderButtons } from "./providers/buttons.tsx"
import { useProviderPage } from "./providers/page.ts"
import { useNeedsSetup } from "./setup-status.ts"
import { SignInHeading } from "./sign-in-heading.tsx"
import { SignUp } from "./sign-up.tsx"
import { useWaysIn, type SignInProviders } from "./ways-in.ts"

/**
 * Signs people in or makes them an account, or leads to setup while the app
 * has no system admin.
 */
export default function SignIn({
  onSignedIn,
  offerSignUp,
  invite,
  children,
}: SignInProps) {
  const { id } = useModule(contract)
  const { home } = useTenant()
  const [signingUp, setSigningUp] = useState(false)
  const needsSetup = useNeedsSetup({ otherwise: false })
  const { providers, signUpOpen } = useWaysIn()
  useEffect(() => {
    if (needsSetup) window.location.replace(`${home}/${id}/setup`)
  }, [needsSetup, home, id])
  if (needsSetup) return <Loader label="Opening setup…" />
  if (signingUp) {
    return (
      <SignUp
        providers={providers}
        invite={invite}
        onSignedIn={onSignedIn}
        onCancel={() => setSigningUp(false)}
      >
        {children}
      </SignUp>
    )
  }
  return (
    <SignInForm
      providers={providers}
      invite={invite}
      onSignedIn={onSignedIn}
      onSignUp={
        offerSignUp && (signUpOpen || invite)
          ? () => setSigningUp(true)
          : undefined
      }
    >
      {children}
    </SignInForm>
  )
}

function SignInForm({
  providers,
  invite,
  onSignedIn,
  onSignUp,
  children,
}: SignInProps & {
  providers: SignInProviders
  /** Left out when people can't make their own account. */
  onSignUp: (() => void) | undefined
}) {
  const { api, q } = useModule(contract)
  const page = useProviderPage(api.startProviderSignIn, invite)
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
      <SignInHeading action="Sign in">{children}</SignInHeading>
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
      {onSignUp ? (
        <Button
          variant="link"
          className="h-11 justify-self-start px-0 text-sm"
          onClick={onSignUp}
        >
          Create an account
        </Button>
      ) : null}
    </div>
  )
}
