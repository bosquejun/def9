import { useState } from "react"

/** Compiling this for the server fails, so the build passes only when it is left out. */
export default function Screen() {
  const [title, setTitle] = useState("")
  return (
    <input value={title} onChange={(event) => setTitle(event.target.value)} />
  )
}
