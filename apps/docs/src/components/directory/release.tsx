import { Badge } from "@def9/ui/components/badge"

import { directoryPackage, releaseOf, warningOf } from "@/lib/directory"

// Fixed to one time zone, so a page says the same wherever it's built.
const date = new Intl.DateTimeFormat("en-GB", {
  dateStyle: "long",
  timeZone: "UTC",
})

/** What to know before installing a package, such as Deprecated. */
export function Warning({ name }: { name: string }) {
  const warning = warningOf(name)
  return warning ? <Badge variant="warning">{warning}</Badge> : null
}

/** The same on a card, on a line of its own, because it can be long. */
export function CardWarning({ id }: { id: string }) {
  const name = directoryPackage(id)?.package
  return name && warningOf(name) ? (
    <p className="flex">
      <Warning name={name} />
    </p>
  ) : null
}

/** A package's newest version, its date and the Def9 versions it works with. */
export function ReleaseLine({ name }: { name: string }) {
  const release = releaseOf(name)
  if (!release) return null
  const { version, released, def9 } = release
  return (
    <p className="text-sm text-pretty text-muted-foreground tabular-nums">
      Version {version}
      {released && (
        <>
          , released{" "}
          <time dateTime={released}>{date.format(new Date(released))}</time>
        </>
      )}
      {def9 && (
        <>
          . Works with Def9{" "}
          <code className="font-mono wrap-anywhere text-foreground">
            {def9}
          </code>
        </>
      )}
    </p>
  )
}
