"use server"

import auth from "@def9/auth"
import { Def9Error } from "@def9/core"
import { redirect } from "next/navigation"

import { def9 } from "../../def9.ts"

export async function signIn(form: FormData) {
  try {
    await def9.api(auth).signIn({
      email: String(form.get("email")),
      password: String(form.get("password")),
    })
  } catch (error) {
    if (error instanceof Def9Error) redirect(`/account?error=${error.code}`)
    throw error
  }
}

export async function signOut() {
  await def9.api(auth).signOut()
}
