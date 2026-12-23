import {
  AdminPage,
  submitErrors,
  TextField,
  useModule,
  useTenant,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"

import { contract } from "../contract.ts"

/** Names a new organization, makes the person its owner, and opens it. */
export function CreateOrganizationForm() {
  const { api, q } = useModule(contract)
  const { open } = useTenant()
  const create = useMutation(q.createOrganization.mutationOptions())
  const form = useForm({
    defaultValues: { name: "" },
    validators: {
      onSubmit: api.createOrganization.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(() =>
          create
            .mutateAsync(value)
            .then((organization) => open(organization.slug))
        ),
    },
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
      <form.Field name="name">
        {(field) => (
          <TextField
            field={field}
            label="Name"
            placeholder="Acme"
            autoComplete="organization"
          />
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <form.Subscribe selector={(state) => state.isSubmitting}>
        {(submitting) => (
          <Button
            type="submit"
            disabled={submitting}
            className="justify-self-start"
          >
            {submitting ? "Creating…" : "Create organization"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  )
}

export default function NewOrganization() {
  return (
    <AdminPage
      title="New organization"
      width="narrow"
      description="You become its owner, and can invite others once it’s open."
    >
      <div className="max-w-sm">
        <CreateOrganizationForm />
      </div>
    </AdminPage>
  )
}
