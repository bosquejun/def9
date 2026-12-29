import { connection } from "next/server"
import { Suspense } from "react"

import { def9 } from "../../def9.ts"
import changelog from "../../modules/changelog/index.ts"

const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error)

async function visitorInCache() {
  "use cache"
  return def9
    .api(changelog)
    .countReads({ label: "cached" })
    .then(() => "no error", messageOf)
}

async function Mistakes() {
  await connection()
  const change = await def9
    .api(changelog)
    .addEntry({ title: "While rendering" })
    .then(() => "no error", messageOf)
  return (
    <>
      <p>{change}</p>
      <p>{await visitorInCache()}</p>
    </>
  )
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Mistakes />
    </Suspense>
  )
}
