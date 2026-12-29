import feedback from "@def9/feedback"
import { SkeletonGroup, SkeletonText } from "@def9/ui/components/skeleton"
import type { Metadata } from "next"
import { Suspense } from "react"

import { Form } from "../../components/form.tsx"
import { PageTitle } from "../../components/page-title.tsx"
import { def9 } from "../../def9.ts"
import { requireSession } from "../../session.ts"
import { addRequest } from "./actions.ts"

export const metadata: Metadata = { title: "Requests" }

/** Runs as the visitor, on every visit. */
async function Requests() {
  await requireSession()
  const { data } = await def9.api(feedback).listTopFeedbacks()
  return (
    <>
      <Form
        action={addRequest}
        fields={[{ name: "title", label: "What should we build?" }]}
        submitLabel="Add request"
      />
      {data.length ? (
        <ul className="mt-space-xxlarge divide-y border-y">
          {data.map(({ id, title }) => (
            <li key={id} className="py-space-medium text-sm wrap-anywhere">
              {title}
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-space-xxlarge text-sm text-muted-foreground">
          No requests yet. Yours can be the first.
        </p>
      )}
    </>
  )
}

export default function Page() {
  return (
    <>
      <PageTitle title="Requests">
        Everyone who is signed in sees the same list.
      </PageTitle>
      <Suspense
        fallback={
          <SkeletonGroup>
            <SkeletonText className="w-64" />
          </SkeletonGroup>
        }
      >
        <Requests />
      </Suspense>
    </>
  )
}
