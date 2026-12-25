import { Children, isValidElement, type ReactNode } from "react"

import type { CardFacts } from "@/lib/directory-filters"

type Props = { id?: string; href?: string; children?: ReactNode }

/** The elements of a piece of Markdown, without the lines between them. */
export const elements = (children: ReactNode) =>
  Children.toArray(children).filter(isValidElement<Props>)

/** What's inside each of those elements. */
export const parts = (children: ReactNode) =>
  elements(children).map(({ props }) => props.children)

/** The words in a piece of Markdown, without its markup. */
export const textOf = (node: ReactNode): string =>
  Children.toArray(node)
    .map((part) =>
      isValidElement<Props>(part) ? textOf(part.props.children) : String(part)
    )
    .join("")

/**
 * What's inside an entry. scripts/directory.ts writes it as Markdown, in this
 * order: its name, its package on npm, a list of tags, what it does, the
 * command that installs it, and what it adds to and needs, if anything. The
 * tags are its type, its category, and whether it's by another author. A card
 * leaves out what it adds to and needs, which its own page explains, but a
 * search finds them.
 */
export function entryParts(children: ReactNode) {
  const [name, npm, tags, description, command, relations] = parts(children)
  const [type, category, more] = parts(tags)
  return { name, npm, type, category, more, description, command, relations }
}

/**
 * What the search and the filters know about an entry. Not who made it: a
 * search for "auth" would find every package by another author.
 */
export function entryFacts(children: ReactNode): CardFacts {
  const { name, npm, type, category, description, command, relations } =
    entryParts(children)
  return {
    type: textOf(type),
    category: textOf(category),
    text: [name, npm, type, category, description, command, relations]
      .map(textOf)
      .join(" "),
  }
}
