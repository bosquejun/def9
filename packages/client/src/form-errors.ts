import { Def9Error, type ValidationDetails } from "@def9/core"

/** Messages for a form: one for the whole form, and one per field. */
export type FormErrors = {
  form?: string
  fields: Record<string, string>
}

function fieldName(path: readonly (string | number)[]) {
  return path.reduce<string>(
    (name, part) =>
      typeof part === "number"
        ? `${name}[${part}]`
        : name
          ? `${name}.${part}`
          : part,
    ""
  )
}

/**
 * Sorts a failed call into messages for a form. Bad input goes to its fields,
 * named like `title` or `tags[0].name`, and every other failure to the form.
 * TanStack Form takes the result from a submit validator as it is.
 * @param error What the call threw. Anything but a `Def9Error` is thrown again.
 */
export function formErrors(error: unknown): FormErrors {
  if (!(error instanceof Def9Error)) throw error
  const fields: Record<string, string> = {}
  if (error.code === "VALIDATION_FAILED") {
    const { issues } = error.details as ValidationDetails
    for (const { path, message } of issues) {
      const name = fieldName(path)
      // The first issue of a field is the one to fix first.
      if (name) fields[name] ??= message
    }
  }
  return Object.keys(fields).length > 0
    ? { fields }
    : { form: error.message, fields }
}
