import auth from "@def9/auth"
import { Def9Error } from "@def9/core"
import { Suspense } from "react"

import { def9 } from "../../def9.ts"
import changelog from "../../modules/changelog/index.ts"
import { signIn, signOut } from "./actions.ts"

async function Account() {
  // Asked twice at once, and answered by one run.
  const [first, second] = await Promise.all([
    def9.api(changelog).countReads({ label: "account" }),
    def9.api(changelog).countReads({ label: "account" }),
  ])
  const reads = first.data.reads === second.data.reads ? "once" : "twice"
  try {
    const { data } = await def9.api(auth).getSession()
    return (
      <form id="sign-out" action={signOut}>
        <p>{`Signed in as ${data.user.email}, read ${reads}`}</p>
        <button>Sign out</button>
      </form>
    )
  } catch (error) {
    if (!(error instanceof Def9Error)) throw error
    return (
      <form id="sign-in" action={signIn}>
        <p>{`Signed out: ${error.code}, read ${reads}`}</p>
        <input name="email" />
        <input name="password" type="password" />
        <button>Sign in</button>
      </form>
    )
  }
}

export default function Page() {
  return (
    <Suspense fallback={<p>Loading</p>}>
      <Account />
    </Suspense>
  )
}
