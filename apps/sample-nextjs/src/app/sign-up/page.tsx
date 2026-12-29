import { buttonVariants } from "@def9/ui/components/button"
import type { Metadata } from "next"
import Link from "next/link"

import { credentials } from "../../components/credentials.ts"
import { Form } from "../../components/form.tsx"
import { PageTitle } from "../../components/page-title.tsx"
import { signUp } from "../sign-in/actions.ts"

export const metadata: Metadata = { title: "Create an account" }

export default function Page() {
  return (
    <>
      <PageTitle title="Create an account">
        You can add requests once you have one.
      </PageTitle>
      <Form
        action={signUp}
        fields={credentials("new-password")}
        submitLabel="Create account"
      >
        <Link href="/sign-in" className={buttonVariants({ variant: "ghost" })}>
          Sign in instead
        </Link>
      </Form>
    </>
  )
}
