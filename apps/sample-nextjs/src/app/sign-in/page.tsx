import auth from "@def9/auth"
import { buttonVariants } from "@def9/ui/components/button"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Suspense } from "react"

import { credentials } from "../../components/credentials.ts"
import { Form } from "../../components/form.tsx"
import { PageTitle } from "../../components/page-title.tsx"
import { def9 } from "../../def9.ts"
import { signIn } from "./actions.ts"

export const metadata: Metadata = { title: "Sign in" }

async function SignInForm() {
  const { data: setup } = await def9.api(auth).getSetup()
  // Nobody can sign in before the app has its first admin.
  if (setup.needed) redirect("/setup")
  return (
    <Form
      action={signIn}
      fields={credentials("current-password")}
      submitLabel="Sign in"
    >
      <Link href="/sign-up" className={buttonVariants({ variant: "ghost" })}>
        Create an account
      </Link>
    </Form>
  )
}

export default function Page() {
  return (
    <>
      <PageTitle title="Sign in">
        One sign-in covers these pages and the API.
      </PageTitle>
      <Suspense>
        <SignInForm />
      </Suspense>
    </>
  )
}
