import { submitErrors, TextField, useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useEffect, useRef, useState } from "react"

import { contract, type Organization } from "../contract.ts"
import { addressOf } from "./format.ts"
import { LogoField } from "./logo-field.tsx"

const { input } = contract.operations.updateOrganization

/** What an organization is recognized by, for whoever may change it. */
export function DetailsForm({
  organization,
  save,
}: {
  organization: Pick<Organization, "name" | "logo" | "slug">
  /** Sends what changed. What is undefined stays as it is. */
  save: (changes: { name?: string; logo?: string | null }) => Promise<unknown>
}) {
  const { home } = useTenant()
  const [saved, setSaved] = useState(false)
  // What the form holds without this person's changes. It sends only those,
  // because someone else may have saved the rest in the meantime.
  const last = useRef<{ name: string; logo: string | null }>(organization)
  const form = useForm({
    defaultValues: { name: organization.name, logo: organization.logo },
    validators: {
      onSubmit: input.required(),
      onSubmitAsync: ({ value: { name, logo } }) =>
        submitErrors(async () => {
          await save({
            name: name === last.current.name ? undefined : name,
            logo: logo === last.current.logo ? undefined : logo,
          })
          last.current = { name, logo }
        }),
    },
    onSubmit: () => setSaved(true),
  })
  useEffect(() => {
    // Until someone touches it, the form takes over what others save.
    if (!form.state.isTouched) last.current = organization
  }, [form, organization])

  return (
    <form
      noValidate
      className="grid max-w-lg gap-space-large"
      onSubmit={(event) => {
        event.preventDefault()
        setSaved(false)
        void form.handleSubmit()
      }}
    >
      <form.Field name="name">
        {(field) => (
          <TextField field={field} label="Name" autoComplete="organization" />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values.name}>
        {(name) => (
          <form.Field name="logo">
            {(field) => (
              <LogoField
                name={name}
                value={field.state.value}
                onChange={(logo) => field.handleChange(logo)}
              />
            )}
          </form.Field>
        )}
      </form.Subscribe>
      <div className="grid gap-space-xsmall text-sm">
        <span className="leading-snug font-medium">Web address</span>
        <p className="wrap-anywhere">{addressOf(home, organization.slug)}</p>
        <p className="text-pretty text-muted-foreground">
          Members sign in here. It stays the same when the name changes, so
          links keep working.
        </p>
      </div>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      {saved ? (
        <p role="status" className="text-sm text-muted-foreground">
          Saved.
        </p>
      ) : null}
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button
            type="submit"
            disabled={submitting}
            className="justify-self-start"
          >
            {submitting ? "Saving…" : "Save"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}
