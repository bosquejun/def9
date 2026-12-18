import { formErrors, type FormErrors } from "@def9/client"

/** Runs a form's mutation, and returns its failure as messages for the form. */
export async function submitErrors(
  submit: () => Promise<unknown>
): Promise<FormErrors | undefined> {
  try {
    await submit()
    return undefined
  } catch (error) {
    return formErrors(error)
  }
}
