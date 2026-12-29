import type { Metadata } from "next"
import { Suspense } from "react"

import { Form } from "../../components/form.tsx"
import { PageTitle } from "../../components/page-title.tsx"
import { requireSession } from "../../session.ts"
import { publish } from "./actions.ts"

export const metadata: Metadata = { title: "Publish" }

async function PublishForm() {
  await requireSession()
  return (
    <Form
      action={publish}
      fields={[
        { name: "title", label: "Title" },
        { name: "notes", label: "What changed", multiline: true },
      ]}
      submitLabel="Publish"
    />
  )
}

export default function Page() {
  return (
    <>
      <PageTitle title="Publish a release">
        It needs the permission releases:publish, which system admins have.
      </PageTitle>
      <Suspense>
        <PublishForm />
      </Suspense>
    </>
  )
}
