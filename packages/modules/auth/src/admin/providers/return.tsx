import { useModule, useTenant } from "@def9/admin-kit"
import { Button } from "@def9/ui/components/button"
import { Loader } from "@def9/ui/components/loader"
import { useEffect, useRef, useState } from "react"

import { contract } from "../../contract.ts"
import { failed, readAnswer } from "./answer.ts"
import { rememberedInvite, returnToPage } from "./page.ts"

/**
 * Where people come back to from a provider, to sign in or to connect an
 * account. It finishes that, then opens the page they left.
 */
export default function ProviderReturn() {
  const { api } = useModule(contract)
  const { home } = useTenant()
  const [answer] = useState(() => readAnswer(window.location.search))
  const [problem, setProblem] = useState(answer.problem)
  const started = useRef(false)

  useEffect(() => {
    if (answer.problem || started.current) return
    started.current = true
    api.finishProviderSignIn({ ...answer, invite: rememberedInvite() }).then(
      () => returnToPage(home),
      (error: Error) => setProblem(failed(error.message))
    )
  }, [answer, api, home])

  if (!problem) return <Loader label="Finishing…" />
  return (
    <div className="grid gap-space-large">
      <header className="grid gap-space-xsmall">
        <h1 className="text-2xl font-semibold tracking-tight">
          {problem.title}
        </h1>
        <p role="alert" className="text-sm text-pretty text-muted-foreground">
          {problem.text}
        </p>
      </header>
      <Button className="h-11 text-sm" onClick={() => returnToPage(home)}>
        Go back
      </Button>
    </div>
  )
}
