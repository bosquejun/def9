import {
  submitErrors,
  TextField,
  useModule,
  useModuleNavigate,
} from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { useForm } from "@tanstack/react-form"
import { useMutation } from "@tanstack/react-query"
import { useId, useState, type ReactNode } from "react"

import { contract } from "../../contract.ts"
import { formatDate } from "./format.ts"

type Role = {
  id: string
  name: string
  createdAt: string | Date
  updatedAt: string | Date
}

/**
 * A role's name, its record, and removing it, under the role's General tab.
 */
export function RoleDetails({
  role,
  builtIn,
}: {
  role: Role
  builtIn: boolean
}) {
  return (
    <>
      <Section title="Details">
        {builtIn ? (
          <p className="text-sm text-pretty text-muted-foreground">
            The built-in role keeps its name, so the first admin can always find
            it.
          </p>
        ) : (
          <Rename role={role} />
        )}
        <dl className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-space-large gap-y-space-small text-sm">
          <dt className="text-muted-foreground">Added</dt>
          <dd className="tabular-nums">{formatDate(role.createdAt)}</dd>
          <dt className="text-muted-foreground">Updated</dt>
          <dd className="tabular-nums">{formatDate(role.updatedAt)}</dd>
          <dt className="text-muted-foreground">ID</dt>
          <dd className="font-mono text-xs/5 wrap-anywhere">{role.id}</dd>
        </dl>
      </Section>
      <Section
        title="Remove role"
        description={
          builtIn
            ? "The built-in role can\u2019t be removed, and always keeps permission to open the admin and manage roles."
            : "People who hold it lose its permissions. A removed role can\u2019t be brought back."
        }
      >
        {builtIn ? null : <Remove role={role} />}
      </Section>
    </>
  )
}

/**
 * A titled part of a tab, with a rule above it to set it apart and an
 * optional count beside the title and line under it. On a wide page the
 * title sits in a column at the left and the content takes the rest.
 */
export function Section({
  title,
  meta,
  description,
  children,
}: {
  title: string
  meta?: ReactNode
  description?: ReactNode
  children?: ReactNode
}) {
  const id = useId()
  return (
    <section
      aria-labelledby={id}
      className="grid gap-space-medium border-t pt-space-xlarge first:border-t-0 first:pt-0 @3xl/main:grid-cols-[minmax(0,1fr)_minmax(0,2fr)] @3xl/main:gap-space-xxlarge"
    >
      <div className="grid content-start gap-space-xsmall">
        <h2
          id={id}
          className="flex items-baseline gap-space-small text-sm font-semibold"
        >
          {title}
          {meta !== undefined ? (
            <span className="font-normal text-muted-foreground tabular-nums">
              {meta}
            </span>
          ) : null}
        </h2>
        {description ? (
          <p className="text-sm text-pretty text-muted-foreground">
            {description}
          </p>
        ) : null}
      </div>
      <div className="grid min-w-0 content-start gap-space-medium">
        {children}
      </div>
    </section>
  )
}

function Rename({ role }: { role: Role }) {
  const { api, q } = useModule(contract)
  const rename = useMutation(q.renameRole.mutationOptions())
  const form = useForm({
    defaultValues: { name: role.name },
    validators: {
      onSubmit: api.renameRole.definition.input.pick({ name: true }),
      onSubmitAsync: ({ value }) =>
        submitErrors(() => rename.mutateAsync({ id: role.id, ...value })),
    },
  })

  return (
    <form
      noValidate
      className="grid gap-space-small"
      onSubmit={(event) => {
        event.preventDefault()
        void form.handleSubmit()
      }}
    >
      <form.Field name="name">
        {(field) => <TextField field={field} label="Name" autoComplete="off" />}
      </form.Field>
      <form.Subscribe selector={(state) => state.errorMap.onSubmit}>
        {(error) => <FormMessage error={error} />}
      </form.Subscribe>
      <form.Subscribe
        selector={(state) => [state.isSubmitting, state.isDefaultValue]}
      >
        {([submitting, unchanged]) =>
          unchanged ? null : (
            <Button
              type="submit"
              variant="outline"
              disabled={submitting}
              className="justify-self-start"
            >
              {submitting ? "Renaming…" : "Rename"}
            </Button>
          )
        }
      </form.Subscribe>
    </form>
  )
}

/** Removing asks once more in place, since people lose what the role grants. */
function Remove({ role }: { role: Role }) {
  const { q } = useModule(contract)
  const navigate = useModuleNavigate()
  const [confirming, setConfirming] = useState(false)
  const remove = useMutation(q.roles.remove.mutationOptions())

  if (!confirming) {
    return (
      <Button
        variant="destructive"
        className="justify-self-start"
        onClick={() => setConfirming(true)}
      >
        Remove role
      </Button>
    )
  }
  return (
    <div
      role="group"
      aria-label="Remove role"
      className="grid animate-in gap-space-small rounded-lg border border-destructive/30 p-space-medium text-sm duration-200 fade-in"
    >
      <p className="text-pretty">
        Remove <strong className="font-semibold">{role.name}</strong>? Everyone
        who holds it loses its permissions.
      </p>
      {remove.error ? (
        <p role="alert" className="text-error">
          {remove.error.message}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-space-small">
        <Button
          variant="destructive"
          autoFocus
          disabled={remove.isPending}
          onClick={() =>
            remove
              .mutateAsync({ id: role.id })
              .then(() => navigate("/roles"))
              .catch(() => {})
          }
        >
          {remove.isPending ? "Removing…" : "Remove"}
        </Button>
        <Button
          variant="ghost"
          disabled={remove.isPending}
          onClick={() => {
            remove.reset()
            setConfirming(false)
          }}
        >
          Keep it
        </Button>
      </div>
    </div>
  )
}
