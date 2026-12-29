"use server"

import feedback from "@def9/feedback"
import { redirect } from "next/navigation"

import { def9 } from "../../def9.ts"
import { submit, text, type FormState } from "../../form.ts"

export async function addRequest(_: FormState, form: FormData) {
  const state = await submit(() =>
    def9.api(feedback).createFeedback({ title: text(form, "title") })
  )
  if (state.form || state.fields) return state
  redirect("/requests")
}
