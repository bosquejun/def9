import { Badge } from "@def9/ui/components/badge"
import { buttonVariants } from "@def9/ui/components/button"
import Link from "fumadocs-core/link"

import type { DirectoryPackage } from "@/lib/directory"

import { Downloads } from "./downloads.tsx"
import { AdapterDrawing, ExtensionDrawing, ModuleDrawing } from "./drawing.tsx"
import { IconLink } from "./icon-link.tsx"
import { Warning } from "./release.tsx"
import { TypeBadge } from "./tags.tsx"

const drawing = "h-24 w-auto shrink-0 sm:h-34"

/** The top of a package's page, with its drawing on the grid like a docs page. */
export function PackageHeader({ entry }: { entry: DirectoryPackage }) {
  const [extended] = entry.adds
  return (
    <header className="package-header blueprint-sheet flex items-center justify-between gap-space-xlarge max-sm:flex-col-reverse max-sm:items-start">
      <div className="grid min-w-0 gap-space-large">
        <div className="grid gap-space-xsmall">
          <h1 className="font-display text-4xl font-bold tracking-tight wrap-anywhere sm:text-5xl">
            {entry.name}
          </h1>
          <p className="font-mono text-sm wrap-anywhere text-muted-foreground">
            {entry.package}
          </p>
        </div>
        <p className="text-lg text-pretty">{entry.description}</p>
        <div className="flex flex-wrap items-center gap-space-small text-xs text-muted-foreground">
          <TypeBadge type={entry.type} />
          <Badge>{entry.category}</Badge>
          <span>By {entry.author}</span>
          <Downloads name={entry.package} />
          <Warning name={entry.package} />
        </div>
        <div className="flex flex-wrap items-center gap-space-small">
          {entry.docs && (
            <Link href={entry.docs} className={buttonVariants({ size: "lg" })}>
              Read the docs
            </Link>
          )}
          <IconLink icon="code" href={entry.source} label="Code" />
          <IconLink
            icon="npm"
            href={`https://www.npmjs.com/package/${entry.package}`}
            label="npm"
          />
        </div>
      </div>
      {extended ? (
        <ExtensionDrawing
          id={entry.id}
          addsTo={extended.id}
          tone="accent"
          className={drawing}
        />
      ) : entry.type === "Adapter" ? (
        <AdapterDrawing id={entry.id} tone="accent" className={drawing} />
      ) : (
        <ModuleDrawing id={entry.id} tone="accent" className={drawing} />
      )}
    </header>
  )
}
