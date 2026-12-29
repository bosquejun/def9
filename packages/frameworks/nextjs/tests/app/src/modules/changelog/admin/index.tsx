import { defineAdmin } from "@def9/admin-kit"
import { useState } from "react"

import { contract } from "../contract.ts"

/** Compiling this for the server fails, so the build passes only when it is left out. */
function DraftTitle() {
  const [title, setTitle] = useState("")
  return (
    <input
      aria-label="Draft title"
      placeholder="Draft one"
      value={title}
      onChange={(event) => setTitle(event.target.value)}
    />
  )
}

const changelogAdmin = defineAdmin(contract, {
  nav: { label: "Changelog" },
  pages: { "/": async () => ({ default: DraftTitle }) },
})

export default changelogAdmin
