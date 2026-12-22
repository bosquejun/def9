import { Button } from "@def9/ui/components/button"
import { Label } from "@def9/ui/components/label"
import { LabelledInput } from "@def9/ui/components/labelled-input"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@def9/ui/components/select"
import { useId, useState } from "react"
import type { z } from "zod"

import {
  caption,
  display,
  fieldsFor,
  optionValue,
  resourceInput,
  type Row,
} from "./resource-fields.ts"

/** Picks one of a field's values. `empty` names the choice to leave it out. */
function OptionField({
  name,
  options,
  empty,
  defaultValue,
}: {
  name: string
  options: readonly unknown[]
  empty?: string
  defaultValue: unknown
}) {
  const id = useId()
  const items = options.map((value) => ({ value, label: display(value) }))
  if (empty) items.unshift({ value: null, label: empty })
  return (
    <div className="grid gap-space-xsmall">
      <Label htmlFor={id}>{caption(name)}</Label>
      <Select
        name={name}
        items={items}
        defaultValue={defaultValue}
        itemToStringValue={optionValue}
      >
        <SelectTrigger id={id} className="w-full">
          <SelectValue placeholder="Choose an option" />
        </SelectTrigger>
        <SelectContent>
          {items.map(({ value, label }) => (
            <SelectItem key={optionValue(value)} value={value}>
              {label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}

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
      {fields.map(({ name, type, options, nullable, optional }) => {
        const blank = !row && optional
        return options ? (
          <OptionField
            key={name}
            name={name}
            options={options}
            empty={blank ? "Use default" : nullable ? "Unset" : undefined}
            defaultValue={
              row?.[name] ??
              (type === "boolean" && !nullable && !blank ? false : null)
            }
          />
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
      })}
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
