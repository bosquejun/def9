import type { Metadata } from "next"

import { credentials } from "../../components/credentials.ts"
import { Form } from "../../components/form.tsx"
import { PageTitle } from "../../components/page-title.tsx"
import { setUp } from "../sign-in/actions.ts"

export const metadata: Metadata = { title: "First admin" }

export default function Page() {
  return (
    <>
      <PageTitle title="Create the first admin">
        Nobody can sign up or in until this app has one.
      </PageTitle>
      <Form
        action={setUp}
        fields={[
          {
            name: "token",
            label: "Setup token",
            autoComplete: "off",
            hint: "The terminal that runs this app shows a link that ends in it, or it's in DEF9_AUTH_SETUP_TOKEN.",
          },
          ...credentials("new-password"),
        ]}
        submitLabel="Create admin"
      />
    </>
  )
}
