"use client"

import { Button } from "@def9/ui/components/button"
import { FormMessage } from "@def9/ui/components/form-message"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import { startTransition, useActionState, type ReactNode } from "react"

import type { FormAction } from "../form.ts"
import { LabelledTextarea } from "./labelled-textarea.tsx"

type Field = {
  name: string
  label: string
  type?: "email" | "password" | "text"
  autoComplete?: string
  hint?: string
  multiline?: boolean
}

/** A form for a Server Action that answers with messages from the contract. */
export function Form({
  action,
  fields,
  submitLabel,
  children,
}: {
  action: FormAction
  fields: Field[]
  submitLabel: string
  children?: ReactNode
}) {
  const [state, run, pending] = useActionState(action, {})
  return (
    <form
      action={run}
      noValidate
      // React clears a form after its action. This keeps what was typed when
      // the action refuses it, and `action` still works without JavaScript.
      onSubmit={(event) => {
        event.preventDefault()
        const data = new FormData(event.currentTarget)
        startTransition(() => run(data))
      }}
      className="grid gap-space-large"
    >
      {fields.map(({ multiline, type, ...field }) =>
        multiline ? (
          <LabelledTextarea
            key={field.name}
            {...field}
            error={state.fields?.[field.name]}
          />
        ) : (
          <LabelledInput
            key={field.name}
            {...field}
            type={type}
            error={state.fields?.[field.name]}
          />
        )
      )}
      <FormMessage error={state.form} />
      <div className="flex flex-wrap items-center gap-space-medium">
        <Button type="submit" disabled={pending}>
          {submitLabel}
        </Button>
        {children}
      </div>
    </form>
  )
}
