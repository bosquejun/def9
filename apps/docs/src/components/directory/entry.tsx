import { Badge } from "@def9/ui/components/badge"
import { cn } from "@def9/ui/lib/utils"
import Link from "fumadocs-core/link"
import type { ReactNode } from "react"

import { links } from "@/components/home/text"
import { directoryRoute } from "@/lib/shared"

import { Command } from "./command.tsx"
import { ShortDownloads } from "./downloads.tsx"
import {
  AdapterDrawing,
  ExtensionDrawing,
  ModuleDrawing,
  PlaceDrawing,
} from "./drawing.tsx"
import { entryParts, parts, textOf } from "./parts.ts"
import { CardWarning } from "./release.tsx"
import { TypeBadge } from "./tags.tsx"

const card =
  "relative flex min-w-0 flex-col gap-space-medium rounded-md border p-space-large"
const title = "text-base font-semibold wrap-anywhere"
const about = "text-sm text-pretty text-secondary-foreground"
/** Links in small text, above the card's own link and tall enough to tap. */
const small =
  "text-xs wrap-anywhere text-muted-foreground [&_a]:relative [&_a]:py-space-xsmall"

/** One package in the directory. */
export function DirectoryEntry({
  id,
  addsTo,
  children,
}: {
  id: string
  /** The first module that an extension adds to. */
  addsTo?: string
  children: ReactNode
}) {
  const { name, npm, type, category, author, ...entry } = entryParts(children)
  return (
    <li
      id={id}
      className={cn(
        card,
        "scroll-m-28 bg-card transition-colors duration-100 has-[h2_a:hover]:border-input-outline"
      )}
    >
      <div className="flex items-center gap-space-medium">
        {/* As wide as the widest drawing, so that the names line up. */}
        <div className="flex w-18 shrink-0">
          {addsTo ? (
            <ExtensionDrawing id={id} addsTo={addsTo} />
          ) : textOf(type) === "Adapter" ? (
            <AdapterDrawing id={id} />
          ) : (
            <ModuleDrawing id={id} />
          )}
        </div>
        <div className="min-w-0 flex-1">
          {/* The count goes under a name that leaves it no room. */}
          <div className="flex flex-wrap items-baseline justify-between gap-x-space-small">
            <h2 className={title}>
              {/* The whole card leads to the package's page in the directory. */}
              <Link
                href={`${directoryRoute}/${id}`}
                className="after:absolute after:inset-0"
              >
                {name}
              </Link>
            </h2>
            <ShortDownloads id={id} />
          </div>
          <p
            className={cn(
              small,
              "[&_a]:underline-offset-4 [&_a:hover]:text-foreground [&_a:hover]:underline"
            )}
          >
            {npm}
          </p>
        </div>
      </div>
      <p className={about}>{entry.description}</p>
      <CardWarning id={id} />
      {/* At the bottom, so that a row of cards lines up. The category and the
          type each keep a side, so people can compare a column of them. */}
      <div
        className={cn(
          small,
          "mt-auto flex items-start justify-between gap-space-medium"
        )}
      >
        <ul className="flex flex-wrap items-center gap-x-space-small gap-y-space-xsmall">
          <li className="flex">
            <Badge>{category}</Badge>
          </li>
          <li>{author}</li>
        </ul>
        <TypeBadge type={textOf(type)}>{type}</TypeBadge>
      </div>
      <Command command={textOf(entry.command)} />
    </li>
  )
}

/** The place after the last card, for a module of the reader's own. */
export function DirectoryPlace({ children }: { children: ReactNode }) {
  const [name, description] = parts(children)
  return (
    <li
      className={cn(
        card,
        "min-h-56 overflow-hidden border-dashed bg-background"
      )}
    >
      <div className="grid gap-space-xsmall">
        <p className={title}>{textOf(name)}</p>
        <p className={cn(about, links)}>{description}</p>
      </div>
      {/* The rest of the card, up to its edges. */}
      <div className="relative -mx-space-large -mb-space-large flex-1">
        <PlaceDrawing />
      </div>
    </li>
  )
}
