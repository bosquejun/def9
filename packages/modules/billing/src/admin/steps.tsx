import type { ReactNode } from "react"

import { Copyable } from "./parts.tsx"

/** One part of the connection: whether it works, and what to do if not. */
export type Step = {
  id: "key" | "prices" | "events" | "address"
  title: string
  /** `todo` needs someone now. `waiting` needs something else first. */
  state: "ok" | "problem" | "todo" | "waiting" | "optional"
  /** Leave it out when `more` says it all. */
  text?: ReactNode
  /** What to do, in order. */
  tasks?: { id: string; content: ReactNode }[]
  /** Settings or a link worth having at hand once it works. */
  more?: ReactNode
}

export const restart = {
  id: "restart",
  content: "Restart the app, then reload this page.",
}

/** Setting an environment variable, with its name ready to paste. */
export const variable = (name: string, text: string) => ({
  id: name,
  content: (
    <>
      <p>{text}</p>
      <Copyable label={`${name}=`} text={`${name}=`} />
    </>
  ),
})
