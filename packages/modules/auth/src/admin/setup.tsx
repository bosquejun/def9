import {
  isError,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { Loader } from "@def9/ui/components/loader"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useCallback, useEffect, useState } from "react"

import { contract } from "../contract.ts"
import { PasswordField } from "./password-field.tsx"
import { useNeedsSetup } from "./setup-status.ts"
import { useLinkToken } from "./setup-token.ts"

const setupInput = contract.operations.completeSetup.input.omit({ name: true })

/** Where the link in the app's log leads, until the first system admin exists. */
export default function SetupPage() {
  const { home } = useTenant()
  const needed = useNeedsSetup({ otherwise: true })
  const leave = useCallback(() => window.location.replace(home), [home])
  useEffect(() => {
    if (!needed) leave()
  }, [needed, leave])
  return needed ? <Setup onDone={leave} /> : <Loader label="Opening…" />
}

function Setup({ onDone }: { onDone: () => void }) {
  const { api, q } = useModule(contract)
  // Stays set while another try is on its way, so the field doesn't flicker.
  const [refused, setRefused] = useState(false)
  const completeSetup = useMutation({
    ...q.completeSetup.mutationOptions({ invalidate: false }),
    gcTime: 0,
    onError(error) {
      if (isError(error, api.completeSetup, "INVALID_TOKEN")) setRefused(true)
    },
  })
  const form = useForm({
    defaultValues: { token: "", email: "", password: "" },
    validators: {
      onSubmit: setupInput,
      onSubmitAsync: ({ value }) =>
        submitErrors(() => completeSetup.mutateAsync(value)),
    },
    onSubmit: onDone,
  })
  const linkToken = useLinkToken(
    useCallback(
      (token: string) => {
        form.setFieldValue("token", token)
        setRefused(false)
      },
      [form]
    )
  )
  const asksForToken = !linkToken || refused

  return (
    <div className="grid gap-space-large">
      <header className="grid gap-space-xsmall">
        <h1 className="text-2xl font-semibold tracking-tight">
          Create the first admin
        </h1>
        <p className="text-sm text-pretty text-muted-foreground">
          {asksForToken
            ? "Open the setup link from your app’s log, or paste its token here. A link works for an hour, and restarting the app logs a new one."
            : "Nobody can sign up or sign in until you do. This account gets every permission."}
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
        {asksForToken ? (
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
        ) : null}
        <form.Field name="email">
          {(field) => (
            <TextField
              className="h-11"
              field={field}
              label="Email"
              type="email"
              autoComplete="username"
              autoFocus={!asksForToken}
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
    </div>
  )
}
