import { EmptyState } from "@def9/ui/components/empty-state"
import { cacheTag } from "next/cache"

import { PageTitle } from "../components/page-title.tsx"
import { def9 } from "../def9.ts"
import releases from "../modules/releases/index.ts"

const dates = new Intl.DateTimeFormat("en", {
  dateStyle: "long",
  timeZone: "UTC",
})

/** Asks as nobody, so everyone can share the answer that Next.js keeps. */
async function getReleases() {
  "use cache"
  cacheTag("releases")
  const { data } = await def9.api(releases).asPublic().listReleases()
  return data
}

export default async function Page() {
  const all = await getReleases()
  return (
    <>
      <PageTitle title="Changelog">
        Next.js builds this page ahead of time. Publishing a release clears it.
      </PageTitle>
      {all.length ? (
        <ol className="divide-y border-y">
          {all.map(({ id, title, notes, createdAt }) => (
            <li key={id} className="grid gap-space-xsmall py-space-large">
              <time
                dateTime={createdAt}
                className="text-xs text-muted-foreground"
              >
                {dates.format(new Date(createdAt))}
              </time>
              <h2 className="text-base font-semibold wrap-anywhere">{title}</h2>
              <p className="text-sm wrap-anywhere whitespace-pre-line text-muted-foreground">
                {notes}
              </p>
            </li>
          ))}
        </ol>
      ) : (
        <EmptyState layout="stacked" heading="No releases yet">
          An admin can publish the first one.
        </EmptyState>
      )}
    </>
  )
}
