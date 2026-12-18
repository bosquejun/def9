import {
  AdminPage,
  ModuleLink,
  submitErrors,
  TextField,
  useModule,
  useModuleNavigate,
} from "@def9/admin-kit"
import { Button, buttonVariants } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"

import { contract } from "../../contract.ts"

/** Names a new role, then opens it so its permissions can be chosen. */
export default function NewRole() {
  const { api, q } = useModule(contract)
  const navigate = useModuleNavigate()
  const create = useMutation(q.createRole.mutationOptions())
  const form = useForm({
    defaultValues: { name: "" },
    validators: {
      onSubmit: api.createRole.definition.input,
      onSubmitAsync: ({ value }) =>
        submitErrors(async () => {
          const role = await create.mutateAsync(value)
          void navigate("/roles/$id", { id: role.id })
        }),
    },
  })

  return (
    <AdminPage
      back={{ to: "/roles", label: "Roles" }}
      width="narrow"
      title="New role"
      description="A role starts with no permissions. Once it's created, you choose them and give it to people."
    >
      <form
        noValidate
        aria-label="New role"
        className="grid gap-space-large"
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
              autoFocus
              autoComplete="off"
              placeholder="editor"
              className="max-w-sm"
            />
          )}
        </form.Field>
        <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
          {(error) => <FormMessage error={error} />}
        </form.Subscribe>
        <div className="flex flex-wrap gap-space-small">
          <form.Subscribe selector={(state) => state.isSubmitting}>
            {(submitting) => (
              <Button type="submit" disabled={submitting}>
                {submitting ? "Creating…" : "Create role"}
              </Button>
            )}
          </form.Subscribe>
          <ModuleLink
            to="/roles"
            className={buttonVariants({ variant: "ghost" })}
          >
            Cancel
          </ModuleLink>
        </div>
      </form>
    </AdminPage>
  )
}
