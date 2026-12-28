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
import { ProviderButtons } from "./providers/buttons.tsx"
import { useProviderPage } from "./providers/page.ts"
import { SignInHeading } from "./sign-in-heading.tsx"
import type { SignInProviders } from "./ways-in.ts"

// Whoever they work with here knows them by their name.
const signUpInput = contract.operations.signUp.input.required({ name: true })

/** Creates an account for someone who has none, and signs them in. */
export function SignUp({
  providers,
  invite,
  onSignedIn,
  onCancel,
  children,
}: SignInProps & { providers: SignInProviders; onCancel: () => void }) {
  const { api, q } = useModule(contract)
  const page = useProviderPage(api.startProviderSignIn, invite)
  const signUp = useMutation({
    ...q.signUp.mutationOptions({ invalidate: false }),
    gcTime: 0,
  })
  const form = useForm({
    defaultValues: { name: "", email: "", password: "" },
    validators: {
      onSubmit: signUpInput,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => signUp.mutateAsync({ ...value, invite })),
    },
    onSubmit: onSignedIn,
  })

  return (
    <div className="grid gap-space-large">
      <SignInHeading action="Create an account">{children}</SignInHeading>
      <form
        noValidate
        className="grid gap-space-medium"
        onSubmit={(event) => {
          event.preventDefault()
          void form.handleSubmit()
        }}
      >
        <form.Field name="name">
          {(field) => (
            <TextField
              className="h-11"
              field={field}
              label="Name"
              autoComplete="name"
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
              {submitting ? "Creating…" : "Create account"}
            </Button>
          )}
        </form.Subscribe>
      </form>
      <ProviderButtons providers={providers} page={page} />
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
