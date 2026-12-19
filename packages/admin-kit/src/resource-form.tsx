import { Button } from "@def9/ui/components/button"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import { useState } from "react"
import type { z } from "zod"

import {
  caption,
  fieldsFor,
  resourceInput,
  type Row,
} from "./resource-fields.ts"

export function ResourceForm({
  schema,
  row,
  save,
  cancel,
}: {
  schema: z.ZodType
  row?: Row
  save: (input: Record<string, unknown>) => Promise<unknown>
  cancel: () => void
}) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState("")
  const fields = fieldsFor(schema)
  async function submit(form: HTMLFormElement) {
    if (pending) return
    setPending(true)
    setError("")
    try {
      const input = resourceInput(schema, new FormData(form), row)
      const parsed = await schema.safeParseAsync(input)
      if (!parsed.success) {
        const issue = parsed.error.issues[0]
        setError(
          [caption(String(issue.path[0] ?? "")), issue.message]
            .filter(Boolean)
            .join(" — ")
        )
        return
      }
      await save(input)
    } catch (err) {
      setError(err instanceof Error ? err.message : "Unable to save changes.")
    } finally {
      setPending(false)
    }
  }
  return (
    <form
      noValidate
      className="grid gap-space-large"
      onSubmit={(e) => {
        e.preventDefault()
        void submit(e.currentTarget)
      }}
    >
      {fields.map(({ name, type, nullable, optional }) =>
        type === "boolean" ? (
          <label
            className="grid gap-space-xsmall text-sm font-medium"
            key={name}
          >
            {caption(name)}
            <select
              className="h-9 rounded-md border bg-background px-space-medium"
              name={name}
              defaultValue={String(
                row?.[name] ?? (nullable || (!row && optional) ? "" : false)
              )}
            >
              {!row && optional ? (
                <option value="">Use default</option>
              ) : (
                nullable && <option value="">Unset</option>
              )}
              <option value="true">Yes</option>
              <option value="false">No</option>
            </select>
          </label>
        ) : (
          <LabelledInput
            key={name}
            name={name}
            label={caption(name)}
            type={type === "number" ? "number" : "text"}
            step={type === "number" ? "any" : undefined}
            defaultValue={String(row?.[name] ?? "")}
          />
        )
      )}
      {error && (
        <p role="alert" className="text-sm text-error">
          {error}
        </p>
      )}
      <div className="flex gap-space-small">
        <Button type="submit" disabled={pending}>
          {pending ? "Saving…" : row ? "Save changes" : "Create"}
        </Button>
        <Button
          variant="outline"
          type="button"
          disabled={pending}
          onClick={cancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  )
}
