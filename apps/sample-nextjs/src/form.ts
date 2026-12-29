import { formErrors, type FormErrors } from "@def9/client"

/** What a form shows after a submit that didn't work. */
export type FormState = Partial<FormErrors>

export type FormAction = (
  state: FormState,
  form: FormData
) => Promise<FormState>

/** Reads a text field, which is empty when the browser didn't send it. */
export function text(form: FormData, name: string) {
  const value = form.get(name)
  return typeof value === "string" ? value : ""
}

/** Runs an operation and turns what it refuses into messages for the form. */
export async function submit(call: () => Promise<unknown>): Promise<FormState> {
  try {
    await call()
    return {}
  } catch (error) {
    return formErrors(error)
  }
}
