import {
  ConfirmDialog,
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
import { isAutomaticRole, isBuiltInRole, systemAdminRole } from "../../roles.ts"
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
  fixed,
}: {
  role: Role
  /** Why the viewer can't change the role, if so. */
  fixed?: string | undefined
}) {
  const isAdmin = role.id === systemAdminRole.id
  const automatic = isAutomaticRole(role.id)
  const builtIn = isBuiltInRole(role.id)
  return (
    <>
      <Section title="Details">
        {fixed ? (
          <p className="text-sm text-pretty text-muted-foreground">{fixed}</p>
        ) : isAdmin ? (
          <p className="text-sm text-pretty text-muted-foreground">
            This built-in role keeps its name, so the first admin can always
            find it.
          </p>
        ) : automatic ? (
          <p className="text-sm text-pretty text-muted-foreground">
            This built-in role keeps its name.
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
          isAdmin
            ? "The built-in role can\u2019t be removed, and always keeps permission to open the admin and manage roles."
            : automatic
              ? "This built-in role can\u2019t be removed. To close what it opens, take its permissions away."
              : builtIn
                ? "The built-in role can\u2019t be removed, because owners need it."
                : fixed
                  ? fixed
                  : "People who hold it lose its permissions. A removed role can\u2019t be brought back."
        }
      >
        {builtIn || fixed ? null : <Remove role={role} />}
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

/** Removing asks first in a dialog, since people lose what the role grants. */
function Remove({ role }: { role: Role }) {
  const { q } = useModule(contract)
  const navigate = useModuleNavigate()
  const remove = useMutation(q.roles.remove.mutationOptions())

  return (
    <ConfirmDialog
      trigger={
        <Button variant="destructive" className="justify-self-start">
          Remove role
        </Button>
      }
      title={`Remove ${role.name}?`}
      description="Everyone who holds it loses its permissions. A removed role can’t be brought back."
      confirmLabel="Remove role"
      pendingLabel="Removing…"
      onConfirm={async () => {
        await remove.mutateAsync({ id: role.id })
        await navigate("/roles")
      }}
    />
  )
}
