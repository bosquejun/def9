import { Suspense } from "react"

import { def9 } from "../../def9.ts"
import changelog from "../../modules/changelog/index.ts"

/** The service reads the clock, which Next.js doesn't allow in a page it builds ahead of time. */
async function Clock() {
  const { data } = await def9.api(changelog).asPublic().readClock()
  return <p>{`Now ${data.now}`}</p>
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Clock />
    </Suspense>
  )
}
