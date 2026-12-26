import { ArrowLeft01Icon } from "@hugeicons/core-free-icons"
import { Icon } from "@def9/ui/components/icon"
import Link from "fumadocs-core/link"
import type { Metadata } from "next"
import type { ReactNode } from "react"

import { Command } from "@/components/directory/command"
import { PackageHeader } from "@/components/directory/header"
import { Readme } from "@/components/directory/readme"
import { ReleaseLine } from "@/components/directory/release"
import { links } from "@/components/home/text"
import {
  directoryPackage,
  directoryPackages,
  type DirectoryPackage,
} from "@/lib/directory"
import { pageMetadata } from "@/lib/metadata"
import { usageOf } from "@/lib/readme"
import { appName, directoryRoute, docsRoute } from "@/lib/shared"

export const dynamicParams = false

type Props = { params: Promise<{ id: string }> }

async function packageIn({ params }: Props) {
  const { id } = await params
  return directoryPackage(id)!
}

/** What each type is called in a sentence. */
const kinds = {
  Module: "A module",
  Extension: "An extension",
  Adapter: "An adapter",
}

const and = new Intl.ListFormat("en-GB")

/** Links to other packages in a sentence, such as "Billing and Auth". */
function Names({ of }: { of: DirectoryPackage["first"] }) {
  const ids = new Map(of.map(({ id, name }) => [name, id]))
  return and.formatToParts(ids.keys()).map(({ type, value }) =>
    type === "element" ? (
      <Link key={value} href={`${directoryRoute}/${ids.get(value)}`}>
        {value}
      </Link>
    ) : (
      value
    )
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="grid gap-space-medium border-t pt-space-xlarge">
      <h2 className="text-lg font-semibold">{title}</h2>
      {children}
    </section>
  )
}

/**
 * A package's own page in the directory. Every package gets the same one,
 * whoever makes it, so a card never leads to a page that Def9 doesn't write.
 */
export default async function PackagePage(props: Props) {
  const entry = await packageIn(props)
  const [extended] = entry.adds
  const text = `text-pretty text-muted-foreground ${links}`
  const usage = usageOf(entry)
  return (
    <div className="landing-width flex-1 pt-space-xlarge pb-space-xxlarge">
      <div className="mx-auto grid max-w-2xl min-w-0 gap-space-xlarge">
        <Link
          href={directoryRoute}
          className="flex w-fit items-center gap-space-xsmall py-space-xsmall text-sm text-muted-foreground hover:text-foreground"
        >
          <Icon icon={ArrowLeft01Icon} className="size-4" />
          Directory
        </Link>
        <PackageHeader entry={entry} />
        <Section title="Install">
          {entry.first.length > 0 && (
            <p className={text}>
              Your app needs <Names of={entry.first} /> first.
            </p>
          )}
          <Command command={entry.command} />
          <ReleaseLine name={entry.package} />
          {!entry.official && (
            <p className={text}>
              Then{" "}
              <Link
                href={
                  entry.type === "Adapter"
                    ? `${docsRoute}/adapters`
                    : `${docsRoute}/modules#install-a-module`
                }
              >
                add it to your config
              </Link>
              . {appName} doesn’t make or check this package, so read its code
              before you install it.
            </p>
          )}
        </Section>
        {usage && (
          <Section title="Use it">
            <Readme>{usage}</Readme>
          </Section>
        )}
        {extended && (
          <Section title="What it adds to">
            <ul className="grid gap-space-small">
              {entry.adds.map(({ id, name, operations }) => (
                <li key={id} className={text}>
                  <Link href={`${directoryRoute}/${id}`}>{name}</Link>:{" "}
                  {and.formatToParts(operations).map(({ type, value }) =>
                    type === "element" ? (
                      <code
                        key={value}
                        className="font-mono text-sm wrap-anywhere text-foreground"
                      >
                        {value}
                      </code>
                    ) : (
                      value
                    )
                  )}
                </li>
              ))}
            </ul>
          </Section>
        )}
      </div>
    </div>
  )
}

export function generateStaticParams() {
  return directoryPackages().map(({ id }) => ({ id }))
}

export async function generateMetadata(props: Props): Promise<Metadata> {
  const { id, name, type, description } = await packageIn(props)
  return {
    ...pageMetadata({
      title: `${name} ${type.toLowerCase()}`,
      description: `${description} ${kinds[type]} for ${appName}.`,
      path: `${directoryRoute}/${id}`,
    }),
    // The docs answer the same searches, and say more.
    robots: { index: false },
  }
}
