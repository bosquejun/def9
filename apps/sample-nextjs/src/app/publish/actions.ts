"use server"

import { updateTag } from "next/cache"
import { redirect } from "next/navigation"

import { def9 } from "../../def9.ts"
import { submit, text, type FormState } from "../../form.ts"
import releases from "../../modules/releases/index.ts"

export async function publish(_: FormState, form: FormData) {
  const state = await submit(() =>
    def9.api(releases).publishRelease({
      title: text(form, "title"),
      notes: text(form, "notes"),
    })
  )
  if (state.form || state.fields) return state
  // Clears the changelog. One published through the API doesn't, until Def9
  // clears cached pages by itself.
  updateTag("releases")
  redirect("/")
}
