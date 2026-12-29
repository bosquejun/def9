"use server"

import auth from "@def9/auth"
import { redirect } from "next/navigation"

import { def9 } from "../../def9.ts"
import { submit, text, type FormState } from "../../form.ts"

export async function signIn(_: FormState, form: FormData) {
  const state = await submit(() =>
    def9.api(auth).signIn({
      email: text(form, "email"),
      password: text(form, "password"),
    })
  )
  if (state.form || state.fields) return state
  redirect("/requests")
}

export async function signUp(_: FormState, form: FormData) {
  const state = await submit(() =>
    def9.api(auth).signUp({
      email: text(form, "email"),
      password: text(form, "password"),
    })
  )
  if (state.form || state.fields) return state
  redirect("/requests")
}

export async function setUp(_: FormState, form: FormData) {
  const state = await submit(() =>
    def9.api(auth).completeSetup({
      token: text(form, "token"),
      email: text(form, "email"),
      password: text(form, "password"),
    })
  )
  if (state.form || state.fields) return state
  redirect("/publish")
}

export async function signOut() {
  await def9.api(auth).signOut()
  redirect("/")
}
