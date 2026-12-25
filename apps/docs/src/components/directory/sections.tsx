import { buttonVariants } from "@def9/ui/components/button"
import Link from "fumadocs-core/link"
import type { ReactNode } from "react"

import { heading, links, textLink } from "@/components/home/text"

import { DirectoryCards } from "./cards.tsx"
import { OpeningDrawing } from "./drawing.tsx"
import { elements, entryFacts, parts, textOf } from "./parts.ts"

/** What the two kinds are, in the headline and the drawing, then how to get one. */
export function DirectoryOpening({ children }: { children: ReactNode }) {
  const [lead, about] = parts(children)
  return (
    <div className="landing-width directory-opening relative grid gap-space-xlarge">
      <h1 className="directory-title font-display font-bold tracking-tight">
        <span className="block text-muted-foreground">
          Modules add features.
        </span>{" "}
        <span className="block">Extensions build on them.</span>
      </h1>
      <div className={`directory-about grid gap-space-medium ${links}`}>
        <p className="text-xl leading-[1.4] font-medium tracking-[-0.01em] text-balance">
          {lead}
        </p>
        <p className="text-base text-pretty text-muted-foreground">{about}</p>
      </div>
      <OpeningDrawing className="directory-drawing" />
    </div>
  )
}

/** What to know about the packages that Def9 doesn't make. */
export function DirectoryNote({ children }: { children: ReactNode }) {
  return (
    <div className="landing-width">
      <div
        className={`mb-space-xlarge max-w-[75ch] text-sm text-pretty text-muted-foreground ${links}`}
      >
        {children}
      </div>
    </div>
  )
}

/** Every module and extension as a card, with what people can look it up by. */
export function DirectoryList({ children }: { children: ReactNode }) {
  // The generated entries come as one piece, before the place after them.
  const [entries, place] = elements(children)
  const cards = elements(entries?.props.children).map((card) => ({
    ...entryFacts(card.props.children),
    card,
  }))
  return (
    <div className="landing-width directory-list">
      <DirectoryCards cards={cards} place={place} />
    </div>
  )
}

/** What an author does to get a card, in order, beside the entry it takes. */
export function DirectoryClose({ children }: { children: ReactNode }) {
  const [title, steps, actions, example] = elements(children)
  const [edit, guide] = elements(actions?.props.children)
  return (
    <section className="border-t">
      <div className="landing-width landing-section grid items-center gap-space-xxlarge lg:grid-cols-2">
        <div className="grid max-w-[65ch] gap-space-xlarge">
          <h2 id={title?.props.id} className={`${heading} scroll-m-28`}>
            {title?.props.children}
          </h2>
          <ol className="grid gap-space-large">
            {parts(steps?.props.children).map((step, index) => {
              const [name, about] = parts(step)
              return (
                <li key={index} className="flex gap-space-medium">
                  <span
                    aria-hidden
                    className="flex size-6 shrink-0 items-center justify-center rounded-sm border bg-card font-mono text-xs text-muted-foreground"
                  >
                    {index + 1}
                  </span>
                  <div>
                    <p className="font-semibold">{textOf(name)}</p>
                    <p className="text-sm text-pretty text-muted-foreground">
                      {about}
                    </p>
                  </div>
                </li>
              )
            })}
          </ol>
          <div className="flex flex-wrap items-center gap-x-space-large gap-y-space-medium">
            <Link
              href={edit?.props.href}
              className={buttonVariants({ size: "lg" })}
            >
              {edit?.props.children}
            </Link>
            <Link href={guide?.props.href} className={`text-sm ${textLink}`}>
              {guide?.props.children}
            </Link>
          </div>
        </div>
        {/* People read the whole entry here, so its long lines wrap. */}
        <div className="min-w-0 [&_figure]:my-0 [&_pre]:w-full [&_pre]:wrap-anywhere [&_pre]:whitespace-pre-wrap">
          {example}
        </div>
      </div>
    </section>
  )
}
