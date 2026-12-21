import { Block, BlockDrawing, Footprint } from "@def9/ui/components/block"
import { buttonVariants } from "@def9/ui/components/button"
import { Icon } from "@def9/ui/components/icon"
import { ArrowRight01Icon } from "@hugeicons/core-free-icons"
import Link from "next/link"
import { Fragment } from "react"

import { Guides } from "@/components/home/guides"
import { Installer } from "@/components/home/installer"
import { ModuleLayers } from "@/components/home/module-layers"
import { readModuleFacts, type ModuleFacts } from "@/lib/module-facts"
import { count, moduleIcons, type ModuleId } from "@/lib/modules"
import { tagline } from "@/lib/shared"

const modules: { id: ModuleId; name: string; description: string }[] = [
  {
    id: "auth",
    name: "Auth",
    description:
      "Accounts, sessions, passwords, roles, permissions and API keys.",
  },
  {
    id: "organizations",
    name: "Organizations",
    description:
      "Teams with members, roles and invites, each with its own data.",
  },
  {
    id: "admin",
    name: "Admin",
    description:
      "A React admin made of the screens your installed modules bring.",
  },
]

const heading =
  "font-display text-3xl font-bold tracking-tight text-balance sm:text-4xl"

const textLink =
  "text-foreground underline underline-offset-4 decoration-input-outline hover:decoration-current"

function Hero({ facts }: { facts: ModuleFacts }) {
  return (
    <section className="hero blueprint-sheet overflow-hidden border-b">
      <div className="landing-width installer gap-x-space-xxlarge">
        <h1 className="installer-title font-display font-bold tracking-tight text-balance">
          {/* Wrap between the sentences, not inside one. */}
          {tagline.split(/(?<=\.) /).map((sentence) => (
            <Fragment key={sentence}>
              <span className="inline-block">{sentence}</span>{" "}
            </Fragment>
          ))}
        </h1>
        <div className="installer-intro relative flex flex-col items-start gap-space-xlarge">
          <p className="max-w-[60ch] text-base text-pretty text-muted-foreground">
            Def9 (pronounced “define”) is a TypeScript framework of installable
            full-stack features. Each module ships its own database tables, API
            and optional admin screens, all typed from one Zod contract.
          </p>
          <Link href="/docs/install" className={buttonVariants({ size: "lg" })}>
            Get started
            <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
          </Link>
        </div>
        <Installer facts={facts} />
      </div>
    </section>
  )
}

function Example() {
  return (
    <section className="landing-width landing-section flex flex-col gap-space-xxlarge">
      <div className="flex max-w-[65ch] flex-col gap-space-medium">
        <h2 className={heading}>Write the contract, get the rest</h2>
        <p className="text-pretty text-muted-foreground">
          You describe the data and who may use it, then write what each
          operation does. Def9 handles routes, validation, permission checks and
          client types.
        </p>
      </div>
      <ModuleLayers />
    </section>
  )
}

function Modules({ facts }: { facts: ModuleFacts }) {
  const row =
    "grid grid-cols-[4rem_1fr] items-center gap-x-space-large gap-y-space-xsmall py-space-large md:grid-cols-[5rem_12rem_1fr_auto] md:gap-x-space-xlarge"
  return (
    <section className="border-t">
      <div className="landing-width landing-section flex flex-col gap-space-xxlarge">
        <div className="flex max-w-[65ch] flex-col gap-space-medium">
          <h2 className={heading}>Three modules so far</h2>
          <p className="text-pretty text-muted-foreground">
            Install the ones you need with{" "}
            <code className="font-mono text-[0.8125rem] whitespace-nowrap text-foreground">
              npx def9 add
            </code>
            . Yours are built the same way.
          </p>
        </div>
        <ul className="divide-y border-y">
          {modules.map(({ id, name, description }) => (
            <li key={id} className={row}>
              <BlockDrawing className="w-full max-md:row-span-3 max-md:self-start">
                <Block
                  icon={moduleIcons[id]}
                  tone={id === "auth" ? "accent" : "neutral"}
                />
              </BlockDrawing>
              <h3 className="font-semibold">
                <Link
                  href={`/docs/${id}`}
                  className="underline-offset-4 hover:underline"
                >
                  {name}
                </Link>
              </h3>
              <p className="text-pretty text-muted-foreground max-md:col-start-2">
                {description}
              </p>
              <p className="text-sm text-muted-foreground tabular-nums max-md:col-start-2 md:text-right">
                {count(facts[id].operations, "operation")}
                {facts[id].permissions
                  ? `, ${count(facts[id].permissions, "permission")}`
                  : null}
              </p>
            </li>
          ))}
          <li className={row}>
            <BlockDrawing className="w-full max-md:row-span-3 max-md:self-start">
              <Footprint />
            </BlockDrawing>
            <h3 className="font-semibold">Billing</h3>
            <p className="text-pretty text-muted-foreground max-md:col-start-2">
              Plans, checkout and subscriptions.
            </p>
            <p className="text-sm text-muted-foreground max-md:col-start-2 md:text-right">
              <Link href="/docs/roadmap" className={textLink}>
                Planned
              </Link>
            </p>
          </li>
          <li className={row}>
            <BlockDrawing className="w-full max-md:row-span-2 max-md:self-start">
              <Footprint />
            </BlockDrawing>
            <h3 className="font-semibold">Yours</h3>
            <p className="text-pretty text-muted-foreground max-md:col-start-2">
              <Link href="/docs/waitlist" className={textLink}>
                Build a waitlist
              </Link>{" "}
              in the tutorial, from contract to database.
            </p>
          </li>
        </ul>
      </div>
    </section>
  )
}

/** The modules as one app, with room for billing and the reader's own. */
function Assembled() {
  const placed: [ModuleId, number, number][] = [
    ["admin", 0, -38],
    ["organizations", 76, 0],
    ["auth", 0, 38],
  ]
  return (
    <svg
      aria-hidden
      viewBox="-154 -78 384 217"
      className="mx-auto h-auto w-full max-w-xl overflow-visible"
    >
      <Guides offsets={[-76, 0, 76, 152]} />
      <g transform="translate(-76 24)">
        <Footprint />
      </g>
      <g transform="translate(152 62)">
        <Footprint />
      </g>
      {placed.map(([id, x, y]) => (
        <g key={id} transform={`translate(${x} ${y})`}>
          <Block
            icon={moduleIcons[id]}
            tone={id === "auth" ? "accent" : "neutral"}
          />
        </g>
      ))}
    </svg>
  )
}

function Close() {
  return (
    <section className="close blueprint-sheet border-t">
      <div className="landing-width landing-section grid items-center gap-space-xxlarge lg:grid-cols-2">
        <div className="flex flex-col items-start gap-space-xlarge">
          <h2 className="max-w-[20ch] font-display text-4xl font-bold tracking-tight text-balance sm:text-5xl">
            Start with auth. Add more when you need it.
          </h2>
          <p className="max-w-[60ch] text-pretty text-muted-foreground">
            Def9 is in preview, so its APIs can still change. Apps run on Node
            with Fastify and store data in SQLite.{" "}
            <Link href="/docs/roadmap" className={textLink}>
              See what’s missing
            </Link>
            .
          </p>
          <Link href="/docs/install" className={buttonVariants({ size: "lg" })}>
            Create an app
            <Icon icon={ArrowRight01Icon} data-icon="inline-end" />
          </Link>
        </div>
        <Assembled />
      </div>
    </section>
  )
}

export default async function HomePage() {
  const facts = await readModuleFacts()
  return (
    <>
      <Hero facts={facts} />
      <Example />
      <Modules facts={facts} />
      <Close />
    </>
  )
}
